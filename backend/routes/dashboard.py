"""
Dashboard and audit routes.

QA fixes:
  #4  /audit-logs now requires require_admin
  #27 audit-logs returns total count alongside items
  #21 logging.exception used in global handler (see main.py)
"""
from fastapi import APIRouter, Depends, Query
from typing import Optional, List
from backend.schemas.schemas import DashboardStats  # AuditLogResponse removed (BUG-011: was unused)
from backend.middleware.auth import get_current_user, require_admin
from backend.database import get_db
from backend.utils import fmt_row

router = APIRouter(tags=["Dashboard & Audit"])


@router.get("/dashboard", response_model=DashboardStats)
def get_dashboard(current_user: dict = Depends(get_current_user)):
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    COUNT(*)                                    AS total_items,
                    IFNULL(SUM(quantity_total),0)               AS total_qty,
                    IFNULL(SUM(quantity_available),0)           AS available_qty,
                    IFNULL(SUM(quantity_assigned),0)            AS assigned_qty,
                    IFNULL(SUM(purchase_price*quantity_total),0) AS total_value
                FROM hardware
            """)
            totals = cur.fetchone()

            cur.execute("SELECT COUNT(*) AS cnt FROM vendors")
            vendor_count = cur.fetchone()["cnt"]

            cur.execute("SELECT COUNT(*) AS cnt FROM assignments WHERE is_active=1")
            active_assignments = cur.fetchone()["cnt"]

            cur.execute("""
                SELECT id,name,category,quantity_available,low_stock_threshold,quantity_total
                FROM hardware WHERE quantity_available <= low_stock_threshold
                ORDER BY quantity_available ASC LIMIT 10
            """)
            low_stock = cur.fetchall()

            cur.execute("""
                SELECT category,
                       COUNT(*) AS item_types,
                       SUM(quantity_total) AS total_units,
                       SUM(quantity_available) AS available_units
                FROM hardware GROUP BY category ORDER BY total_units DESC
            """)
            by_category = cur.fetchall()

            cur.execute("""
                SELECT status, COUNT(*) AS count FROM hardware GROUP BY status ORDER BY count DESC
            """)
            by_status = cur.fetchall()

            cur.execute("""
                SELECT a.id, a.employee_name, a.department, a.assigned_date,
                       h.name AS hardware_name, h.category, a.is_active
                FROM assignments a
                LEFT JOIN hardware h ON a.hardware_id = h.id
                ORDER BY a.created_at DESC LIMIT 8
            """)
            recent = cur.fetchall()

        def fmtl(rows):
            return [fmt_row(r) for r in rows]

        return DashboardStats(
            total_hardware_items=totals["total_items"] or 0,
            total_quantity=int(totals["total_qty"] or 0),
            available_quantity=int(totals["available_qty"] or 0),
            assigned_quantity=int(totals["assigned_qty"] or 0),
            total_vendors=vendor_count,
            active_assignments=active_assignments,
            total_asset_value=float(totals["total_value"] or 0),
            low_stock_items=fmtl(low_stock),
            by_category=fmtl(by_category),
            by_status=fmtl(by_status),
            recent_assignments=[{**fmt_row(r), "is_active": bool(r["is_active"])} for r in recent],
        )
    finally:
        conn.close()


# QA #4: require_admin; QA #27: returns total + items
@router.get("/audit-logs")
def get_audit_logs(
    limit:      int            = Query(50, ge=1, le=500),
    offset:     int            = Query(0, ge=0),
    table_name: Optional[str]  = Query(None),
    username:   Optional[str]  = Query(None),
    action:     Optional[str]  = Query(None),
    current_user: dict = Depends(require_admin),   # QA #4
):
    conn = get_db()
    try:
        where = "WHERE 1=1"
        params = []
        if table_name:
            where += " AND table_name=%s"; params.append(table_name)
        if username:
            where += " AND username LIKE %s"; params.append(f"%{username}%")
        if action:
            where += " AND action=%s"; params.append(action)

        with conn.cursor() as cur:
            cur.execute(f"SELECT COUNT(*) AS cnt FROM audit_logs {where}", params)
            total = cur.fetchone()["cnt"]

            cur.execute(
                f"SELECT * FROM audit_logs {where} ORDER BY created_at DESC LIMIT %s OFFSET %s",
                params + [limit, offset]
            )
            rows = cur.fetchall()

        items = []
        for r in rows:
            d = fmt_row(r)
            items.append(d)

        return {"total": total, "items": items}
    finally:
        conn.close()
