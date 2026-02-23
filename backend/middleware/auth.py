"""
Authentication middleware.

QA fixes:
  #1    pbkdf2_hmac with random salt replaces plain SHA-256
  #2    In-process rate limiter: 5 attempts / 60 s per IP
  #3    Server-side token blocklist via DB table `token_blocklist`
  #14   X-Forwarded-For: only first IP, split(",")[0].strip()
  #16   Raise ValueError at startup if SECRET_KEY is missing/default
  #28   Multi-proxy XFF chain handled correctly
  BUG-002  Rate limit condition changed from > to >= (fires at 5, not 6)
  BUG-003  _is_token_blocked() now fail-closed on DB error (returns True)
  BUG-004  datetime.utcnow() replaced with datetime.now(timezone.utc)
"""
import hashlib, os, secrets, json, time, uuid, logging
from collections import defaultdict
from threading import Lock
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import HTTPException, Depends, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "../../config/.env"))
log = logging.getLogger("inventory.auth")

# ── QA #16 – hard-fail on weak/missing SECRET_KEY ─────────────────────────
_RAW_KEY = os.getenv("SECRET_KEY", "")
_WEAK    = {"", "CHANGE_THIS_IN_PRODUCTION_PLEASE",
            "CHANGE_THIS_TO_A_RANDOM_64_CHAR_STRING_IN_PRODUCTION",
            "GENERATE_A_STRONG_64_CHAR_RANDOM_HEX_HERE"}
if _RAW_KEY in _WEAK:
    raise ValueError(
        "SECRET_KEY is missing or still set to the default placeholder. "
        "Set a strong random value in config/.env before starting the server."
    )

SECRET_KEY         = _RAW_KEY
ALGORITHM          = "HS256"
TOKEN_EXPIRE_HOURS = int(os.getenv("TOKEN_EXPIRE_HOURS", 8))
APP_ENV            = os.getenv("APP_ENV", "development")

security = HTTPBearer()

# ── QA #2 – in-process rate limiter ───────────────────────────────────────
_rate_lock  = Lock()
_login_hits: dict[str, list] = defaultdict(list)
RATE_WINDOW = 60   # seconds
RATE_MAX    = 5    # max attempts per window

def _check_rate_limit(ip: str):
    now = time.monotonic()
    with _rate_lock:
        hits = [t for t in _login_hits.get(ip, []) if now - t < RATE_WINDOW]
        # BUG-002: append AFTER the guard so the 5th attempt is the last allowed
        if len(hits) >= RATE_MAX:
            log.warning("Rate limit: %s – %d attempts in %ds", ip, len(hits), RATE_WINDOW)
            raise HTTPException(
                status_code=429,
                detail=f"Too many attempts. Wait {RATE_WINDOW}s and try again.",
            )
        hits.append(now)
        _login_hits[ip] = hits


# ── QA #1 – pbkdf2_hmac password hashing (salted, built-in) ──────────────
_ITERATIONS = 260_000   # NIST SP 800-132 recommended minimum

def hash_password(password: str) -> str:
    """Return 'pbkdf2$<hex_salt>$<hex_hash>' — each call generates a fresh salt."""
    salt = secrets.token_hex(32)
    hsh  = hashlib.pbkdf2_hmac(
        "sha256", password.encode(), salt.encode(), _ITERATIONS
    ).hex()
    return f"pbkdf2${salt}${hsh}"


def verify_password(plain: str, stored: str) -> bool:
    """Constant-time verification that handles both pbkdf2 and legacy sha256."""
    try:
        if stored.startswith("pbkdf2$"):
            _, salt, expected = stored.split("$", 2)
            actual = hashlib.pbkdf2_hmac(
                "sha256", plain.encode(), salt.encode(), _ITERATIONS
            ).hex()
            return secrets.compare_digest(actual, expected)
        else:
            # Legacy SHA-256 path – still usable but upgrade on next login
            legacy = hashlib.sha256(plain.encode()).hexdigest()
            return secrets.compare_digest(legacy, stored)
    except Exception:
        return False


# ── JWT helpers ────────────────────────────────────────────────────────────
def create_token(username: str, role: str, full_name: str = "", jti: str = None) -> str:
    jti = jti or str(uuid.uuid4())
    # BUG-004: use timezone-aware UTC datetime (datetime.utcnow() is deprecated)
    now = datetime.now(timezone.utc)
    payload = {
        "sub":       username,
        "role":      role,
        "full_name": full_name or "",
        "jti":       jti,
        "exp":       now + timedelta(hours=TOKEN_EXPIRE_HOURS),
        "iat":       now,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired. Please log in again.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid authentication token.")

    # QA #3 – check blocklist
    if _is_token_blocked(payload.get("jti", "")):
        raise HTTPException(status_code=401, detail="Token revoked. Please log in again.")
    return payload


def _is_token_blocked(jti: str) -> bool:
    if not jti:
        return False
    try:
        from backend.database import get_db
        conn = get_db()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT 1 FROM token_blocklist WHERE jti=%s", (jti,))
                return cur.fetchone() is not None
        finally:
            conn.close()
    except Exception as e:
        # BUG-003: fail-CLOSED — deny access when revocation status is uncertain
        log.error("token_blocklist DB check failed (denying access): %s", e)
        return True


def revoke_token(payload: dict):
    """Add a token's JTI to the blocklist so it can never be reused."""
    jti = payload.get("jti")
    exp = payload.get("exp")
    if not jti:
        return
    try:
        from backend.database import get_db
        conn = get_db()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    "INSERT IGNORE INTO token_blocklist (jti, expires_at) "
                    "VALUES (%s, FROM_UNIXTIME(%s))",
                    (jti, exp)
                )
            conn.commit()
        finally:
            conn.close()
    except Exception as e:
        log.error("Could not revoke token: %s", e)


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    return decode_token(credentials.credentials)


def require_admin(current_user: dict = Depends(get_current_user)) -> dict:
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required for this action.")
    return current_user


# ── Audit logging ──────────────────────────────────────────────────────────
def log_audit(conn, username: str, action: str, table_name: str,
              record_id: int = None, old_values: dict = None,
              new_values: dict = None, ip_address: str = None, user_agent: str = None):
    with conn.cursor() as cur:
        cur.execute("""
            INSERT INTO audit_logs
                (username,action,table_name,record_id,old_values,new_values,ip_address,user_agent)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
        """, (
            username, action, table_name, record_id,
            json.dumps(old_values)  if old_values  else None,
            json.dumps(new_values)  if new_values  else None,
            ip_address,
            (user_agent or "")[:500],
        ))


def get_client_info(request: Request) -> tuple[str, str]:
    """QA #14 / #28 – first IP from XFF chain, fallback to direct IP."""
    xff = request.headers.get("X-Forwarded-For", "")
    ip  = xff.split(",")[0].strip() if xff else (
        request.client.host if request.client else "unknown"
    )
    ua = request.headers.get("User-Agent", "")
    return ip, ua
