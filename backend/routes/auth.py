"""
Auth routes — login, me, logout, change-password.

QA fixes:
  #2      _check_rate_limit called on every login attempt
  #3      POST /logout revokes the JWT server-side
  #15     No longer stores plain default password in comments
  #1      verify_password() uses pbkdf2 (+ legacy sha256 fallback)
  BUG-013 _check_rate_limit also applied to /change-password
"""
from fastapi import APIRouter, HTTPException, Depends, Request
from backend.schemas.schemas import LoginRequest, TokenResponse, ChangePasswordRequest
from backend.middleware.auth import (
    hash_password, verify_password, create_token,
    get_current_user, revoke_token,
    log_audit, get_client_info, _check_rate_limit
)
from backend.database import get_db

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, request: Request):
    ip, ua = get_client_info(request)
    _check_rate_limit(ip)                  # QA #2

    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT * FROM users WHERE username=%s AND is_active=1",
                (data.username.strip(),)
            )
            user = cur.fetchone()

        if not user or not verify_password(data.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid username or password.")

        # Opportunistically upgrade legacy SHA-256 hash to pbkdf2
        if user["password_hash"] and not user["password_hash"].startswith("pbkdf2$"):
            new_hash = hash_password(data.password)
            with conn.cursor() as cur:
                cur.execute(
                    "UPDATE users SET password_hash=%s WHERE id=%s",
                    (new_hash, user["id"])
                )

        with conn.cursor() as cur:
            cur.execute("UPDATE users SET last_login=NOW() WHERE id=%s", (user["id"],))

        log_audit(conn, user["username"], "LOGIN", "users", user["id"],
                  ip_address=ip, user_agent=ua)
        conn.commit()

        token = create_token(user["username"], user["role"], user.get("full_name") or "")
        return TokenResponse(
            access_token=token,
            username=user["username"],
            full_name=user.get("full_name"),
            role=user["role"],
        )
    finally:
        conn.close()


@router.post("/logout")                    # QA #3
def logout(current_user: dict = Depends(get_current_user),
           request: Request = None):
    revoke_token(current_user)
    return {"message": "Logged out successfully."}


@router.get("/me")
def get_me(current_user: dict = Depends(get_current_user)):
    return {
        "username":  current_user["sub"],
        "role":      current_user["role"],
        "full_name": current_user.get("full_name", ""),
    }


@router.post("/change-password")
def change_password(
    data: ChangePasswordRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    # BUG-013: apply rate limit to change-password to prevent old_password brute-force
    ip, ua = get_client_info(request)
    _check_rate_limit(ip)

    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM users WHERE username=%s", (current_user["sub"],))
            user = cur.fetchone()

        if not user or not verify_password(data.old_password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Current password is incorrect.")
        if data.old_password == data.new_password:
            raise HTTPException(status_code=400, detail="New password must differ from current.")

        with conn.cursor() as cur:
            cur.execute(
                "UPDATE users SET password_hash=%s WHERE id=%s",
                (hash_password(data.new_password), user["id"])
            )
        log_audit(conn, current_user["sub"], "CHANGE_PASSWORD", "users", user["id"],
                  ip_address=ip, user_agent=ua)
        conn.commit()

        # Also revoke current token so user must re-login with new password
        revoke_token(current_user)
        return {"message": "Password changed. Please log in again."}
    finally:
        conn.close()
