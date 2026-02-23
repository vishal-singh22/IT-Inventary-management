"""
Shared utilities — fixes QA #25 (duplication), #5 (SQL allowlist), #26 (TODAY alias).
"""
from decimal import Decimal


# ── Column allowlists for safe dynamic UPDATE (QA #5) ──────────────────────
HARDWARE_UPDATABLE   = {"name","category","vendor_id","serial_number","model",
                        "purchase_price","purchase_date","warranty_expiry",
                        "quantity_total","quantity_available","quantity_assigned",
                        "status","low_stock_threshold","notes"}

VENDOR_UPDATABLE     = {"name","contact_person","email","phone","address"}

ASSIGNMENT_UPDATABLE = {"employee_name","employee_id","department","notes"}


def safe_set_clause(fields: dict, allowlist: set):
    bad = set(fields) - allowlist
    if bad:
        raise ValueError(f"Illegal column(s) in update: {bad}")
    clause = ", ".join(f"`{k}` = %s" for k in fields)
    return clause, list(fields.values())


# ── Shared row formatter (QA #25) ──────────────────────────────────────────
def fmt_row(r: dict) -> dict:
    """Convert DB row to JSON-safe dict: datetime→str, Decimal→float."""
    out = {}
    for k, v in r.items():
        if v is None:
            out[k] = None
        elif isinstance(v, Decimal):
            out[k] = float(v)
        elif hasattr(v, "isoformat"):
            out[k] = v.isoformat()
        else:
            out[k] = v
    return out


def serialise_for_audit(r: dict) -> dict:
    return fmt_row(r)
