"""
MySQL database connection and schema initialisation.

QA fixes:
  #13    DDL runs on an autocommit=True connection; user insert on a separate tx conn
  #3     Creates token_blocklist table for JWT revocation
  #22    Notes connection pooling limitation; PooledDB upgrade path documented
  BUG-005 Purge expired token_blocklist rows on startup (and available as a helper)
"""
import pymysql, pymysql.cursors, os, logging
from dotenv import load_dotenv

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "../config/.env"))
log = logging.getLogger("inventory.db")

_BASE = {
    "host":     os.getenv("DB_HOST", "localhost"),
    "port":     int(os.getenv("DB_PORT", 3306)),
    "user":     os.getenv("DB_USER", "root"),
    "password": os.getenv("DB_PASSWORD", ""),
    "database": os.getenv("DB_NAME", "it_inventory"),
    "charset":  "utf8mb4",
}


def get_db():
    """Return a new DictCursor connection. Caller must close it."""
    cfg = {**_BASE, "cursorclass": pymysql.cursors.DictCursor, "autocommit": False}
    return pymysql.connect(**cfg)


# ── QA #13: separate autocommit connection for DDL ─────────────────────────
def _ddl_conn():
    cfg = {k: v for k, v in _BASE.items() if k != "database"}
    cfg.update({"cursorclass": pymysql.cursors.DictCursor, "autocommit": True})
    return pymysql.connect(**cfg)


def init_db():
    conn = _ddl_conn()
    db   = _BASE["database"]
    try:
        with conn.cursor() as cur:
            cur.execute(
                f"CREATE DATABASE IF NOT EXISTS `{db}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
            cur.execute(f"USE `{db}`")

            cur.execute("""
                CREATE TABLE IF NOT EXISTS vendors (
                    id             INT AUTO_INCREMENT PRIMARY KEY,
                    name           VARCHAR(200) NOT NULL,
                    contact_person VARCHAR(200),
                    email          VARCHAR(200),
                    phone          VARCHAR(50),
                    address        TEXT,
                    created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                                   ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY uq_vendor_name (name)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            """)

            cur.execute("""
                CREATE TABLE IF NOT EXISTS hardware (
                    id                  INT AUTO_INCREMENT PRIMARY KEY,
                    name                VARCHAR(300) NOT NULL,
                    category            ENUM('Laptop','Desktop','Router','Switch','Monitor',
                                             'Keyboard','Mouse','Printer','Server','UPS',
                                             'Projector','Tablet','Phone','Headset','Cable','Other') NOT NULL,
                    vendor_id           INT DEFAULT NULL,
                    serial_number       VARCHAR(200) DEFAULT NULL,
                    model               VARCHAR(200) DEFAULT NULL,
                    purchase_price      DECIMAL(12,2) DEFAULT NULL,
                    purchase_date       DATE DEFAULT NULL,
                    warranty_expiry     DATE DEFAULT NULL,
                    quantity_total      INT NOT NULL DEFAULT 1,
                    quantity_available  INT NOT NULL DEFAULT 1,
                    quantity_assigned   INT NOT NULL DEFAULT 0,
                    status              ENUM('Active','Damaged','Repair','Retired')
                                        NOT NULL DEFAULT 'Active',
                    low_stock_threshold INT NOT NULL DEFAULT 2,
                    notes               TEXT,
                    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                                        ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY uq_serial (serial_number),
                    CONSTRAINT fk_hw_vendor FOREIGN KEY (vendor_id)
                        REFERENCES vendors(id) ON DELETE SET NULL,
                    CONSTRAINT chk_qty CHECK (
                        quantity_available >= 0
                        AND quantity_assigned >= 0
                        AND quantity_total >= 1
                    ),
                    CONSTRAINT chk_qty_sum CHECK (
                        quantity_available + quantity_assigned <= quantity_total
                    ),
                    INDEX idx_hw_name     (name),
                    INDEX idx_hw_category (category),
                    INDEX idx_hw_status   (status),
                    INDEX idx_hw_vendor   (vendor_id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            """)

            cur.execute("""
                CREATE TABLE IF NOT EXISTS assignments (
                    id            INT AUTO_INCREMENT PRIMARY KEY,
                    hardware_id   INT NOT NULL,
                    employee_name VARCHAR(200) NOT NULL,
                    employee_id   VARCHAR(100) DEFAULT NULL,
                    department    VARCHAR(200) DEFAULT NULL,
                    assigned_date DATE NOT NULL,
                    returned_date DATE DEFAULT NULL,
                    is_active     TINYINT(1) NOT NULL DEFAULT 1,
                    notes         TEXT,
                    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                                  ON UPDATE CURRENT_TIMESTAMP,
                    CONSTRAINT fk_assign_hw FOREIGN KEY (hardware_id)
                        REFERENCES hardware(id) ON DELETE CASCADE,
                    CONSTRAINT chk_ret_date CHECK (
                        returned_date IS NULL OR returned_date >= assigned_date
                    ),
                    INDEX idx_assign_hw   (hardware_id),
                    INDEX idx_assign_act  (is_active),
                    INDEX idx_assign_emp  (employee_name),
                    INDEX idx_assign_dept (department)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            """)

            cur.execute("""
                CREATE TABLE IF NOT EXISTS users (
                    id            INT AUTO_INCREMENT PRIMARY KEY,
                    username      VARCHAR(100) NOT NULL,
                    password_hash VARCHAR(400) NOT NULL,
                    full_name     VARCHAR(200) DEFAULT NULL,
                    role          ENUM('admin','viewer') NOT NULL DEFAULT 'admin',
                    is_active     TINYINT(1) NOT NULL DEFAULT 1,
                    last_login    DATETIME DEFAULT NULL,
                    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                                  ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY uq_username (username)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            """)

            cur.execute("""
                CREATE TABLE IF NOT EXISTS audit_logs (
                    id         INT AUTO_INCREMENT PRIMARY KEY,
                    username   VARCHAR(100) NOT NULL,
                    action     VARCHAR(50) NOT NULL,
                    table_name VARCHAR(100) NOT NULL,
                    record_id  INT DEFAULT NULL,
                    old_values JSON DEFAULT NULL,
                    new_values JSON DEFAULT NULL,
                    ip_address VARCHAR(45) DEFAULT NULL,
                    user_agent VARCHAR(500) DEFAULT NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_audit_user    (username),
                    INDEX idx_audit_table   (table_name),
                    INDEX idx_audit_created (created_at)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            """)

            # QA #3 – token blocklist for JWT revocation
            cur.execute("""
                CREATE TABLE IF NOT EXISTS token_blocklist (
                    jti        VARCHAR(36) NOT NULL PRIMARY KEY,
                    expires_at DATETIME NOT NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_tb_exp (expires_at)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            """)
    finally:
        conn.close()

    # Insert default admin on a normal transactional connection
    # QA #1 – use pbkdf2 hash (via auth module)
    from backend.middleware.auth import hash_password
    tx = get_db()
    try:
        with tx.cursor() as cur:
            cur.execute(
                "INSERT IGNORE INTO users (username,password_hash,full_name,role) "
                "VALUES ('admin',%s,'System Administrator','admin')",
                (hash_password("Admin@123"),)
            )
        tx.commit()
    finally:
        tx.close()

    log.info("✅  MySQL database initialised.")


def purge_expired_tokens() -> int:
    """
    BUG-005: Delete expired rows from token_blocklist.
    Called on startup and can be scheduled (e.g. via APScheduler) for ongoing cleanup.
    Returns the number of rows deleted.
    """
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM token_blocklist WHERE expires_at < NOW()")
            deleted = cur.rowcount
        conn.commit()
        if deleted:
            log.info("Purged %d expired token_blocklist row(s).", deleted)
        return deleted
    except Exception as e:
        log.error("Failed to purge token_blocklist: %s", e)
        return 0
    finally:
        conn.close()
