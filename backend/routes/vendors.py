"""
Vendor routes.

QA fixes:
  #10    list_vendors returns hardware_count
  #11    get_vendor uses joined query so hardware_count is included
  #5     safe_set_clause() used for UPDATE
  #30    VendorUpdate inherits all validators from VendorBase
  BUG-008 Vendor deletion returns hardware_items_affected count in response
  BUG-010 Raw DB exception no longer exposed in 500 responses
"""
from fastapi import APIRouter, HTTPException, Depends, Request
from typing import List
import logging
from backend.schemas.schemas import VendorCreate, VendorUpdate, VendorResponse
from backend.middleware.auth import get_current_user, require_admin, log_audit, get_client_info
from backend.database import get_db
from backend.utils import fmt_row, serialise_for_audit, safe_set_clause, VENDOR_UPDATABLE

log = logging.getLogger("inventory.vendors")

router = APIRouter(prefix="/vendors", tags=["Vendors"])


def _fetch_vendor(conn, vendor_id: int):
    with conn.cursor() as cur:
        cur.execute("""
            SELECT v.*, COUNT(h.id) AS hardware_count
            FROM vendors v
            LEFT JOIN hardware h ON h.vendor_id = v.id
            WHERE v.id = %s
            GROUP BY v.id
        """, (vendor_id,))
        return cur.fetchone()


@router.get("/", response_model=List[VendorResponse])
def list_vendors(current_user: dict = Depends(get_current_user)):
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT v.*, COUNT(h.id) AS hardware_count
                FROM vendors v
                LEFT JOIN hardware h ON h.vendor_id = v.id
                GROUP BY v.id
                ORDER BY v.name
            """)
            rows = cur.fetchall()
        return [fmt_row(r) for r in rows]
    finally:
        conn.close()


@router.post("/", response_model=VendorResponse, status_code=201)
def create_vendor(data: VendorCreate, request: Request,
                  current_user: dict = Depends(require_admin)):
    conn = get_db()
    try:
        try:
            with conn.cursor() as cur:
                cur.execute("""
                    INSERT INTO vendors (name,contact_person,email,phone,address)
                    VALUES (%s,%s,%s,%s,%s)
                """, (data.name, data.contact_person, data.email, data.phone, data.address))
                vid = cur.lastrowid
        except Exception as e:
            if "Duplicate" in str(e):
                raise HTTPException(409, "A vendor with this name already exists.")
            log.exception("create_vendor DB error")
            raise HTTPException(500, "An internal error occurred. Please try again.")

        ip, ua = get_client_info(request)
        log_audit(conn, current_user["sub"], "CREATE", "vendors", vid,
                  new_values=data.model_dump(), ip_address=ip, user_agent=ua)
        conn.commit()
        return fmt_row(_fetch_vendor(conn, vid))
    finally:
        conn.close()


@router.get("/{vendor_id}", response_model=VendorResponse)
def get_vendor(vendor_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    try:
        row = _fetch_vendor(conn, vendor_id)       # QA #11 – uses joined query
        if not row:
            raise HTTPException(404, "Vendor not found.")
        return fmt_row(row)
    finally:
        conn.close()


@router.put("/{vendor_id}", response_model=VendorResponse)
def update_vendor(vendor_id: int, data: VendorUpdate, request: Request,
                  current_user: dict = Depends(require_admin)):
    conn = get_db()
    try:
        old = _fetch_vendor(conn, vendor_id)
        if not old:
            raise HTTPException(404, "Vendor not found.")

        fields = {k: v for k, v in data.model_dump().items() if v is not None}
        if not fields:
            return fmt_row(old)

        set_clause, vals = safe_set_clause(fields, VENDOR_UPDATABLE)  # QA #5
        with conn.cursor() as cur:
            cur.execute(f"UPDATE vendors SET {set_clause} WHERE id=%s", (*vals, vendor_id))

        ip, ua = get_client_info(request)
        log_audit(conn, current_user["sub"], "UPDATE", "vendors", vendor_id,
                  old_values=serialise_for_audit(old), new_values=fields,
                  ip_address=ip, user_agent=ua)
        conn.commit()
        return fmt_row(_fetch_vendor(conn, vendor_id))
    finally:
        conn.close()


@router.delete("/{vendor_id}")
def delete_vendor(vendor_id: int, request: Request,
                  current_user: dict = Depends(require_admin)):
    conn = get_db()
    try:
        old = _fetch_vendor(conn, vendor_id)
        if not old:
            raise HTTPException(404, "Vendor not found.")

        # BUG-008: surface how many hardware items will be orphaned
        hardware_count = int(old.get("hardware_count") or 0)

        with conn.cursor() as cur:
            cur.execute("DELETE FROM vendors WHERE id=%s", (vendor_id,))
        ip, ua = get_client_info(request)
        log_audit(conn, current_user["sub"], "DELETE", "vendors", vendor_id,
                  old_values=serialise_for_audit(old), ip_address=ip, user_agent=ua)
        conn.commit()

        response = {"message": "Vendor deleted successfully."}
        if hardware_count > 0:
            response["hardware_items_affected"] = hardware_count
            response["warning"] = (
                f"{hardware_count} hardware item(s) had their vendor association removed. "
                "Reassign them to another vendor if needed."
            )
        return response
    finally:
        conn.close()
