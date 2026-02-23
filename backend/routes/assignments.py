"""
Assignment routes.

QA fixes:
  #6     Direct DELETE of active assignment now decrements qty counters
  #12    PUT /return accepts optional returned_date
  #19    SELECT ... FOR UPDATE used to prevent race-condition double-assign
  #5     safe_set_clause for UPDATE
  #25    shared fmt_row / serialise_for_audit
  BUG-007 list_assignments() now has LIMIT/OFFSET pagination
  BUG-012 /employee/{id} falls back to employee_name search when no ID match
"""
from fastapi import APIRouter, HTTPException, Depends, Request, Query
from typing import List, Optional
from datetime import date

from backend.schemas.schemas import (
    AssignmentCreate, AssignmentUpdate, AssignmentReturn, AssignmentResponse
)
from backend.middleware.auth import get_current_user, require_admin, log_audit, get_client_info
from backend.database import get_db
from backend.utils import fmt_row, serialise_for_audit, safe_set_clause, ASSIGNMENT_UPDATABLE

router = APIRouter(prefix="/assignments", tags=["Assignments"])


@router.get("/", response_model=List[AssignmentResponse])
def list_assignments(
    hardware_id: Optional[int]  = Query(None),
    is_active:   Optional[bool] = Query(None),
    department:  Optional[str]  = Query(None, max_length=200),
    employee:    Optional[str]  = Query(None, max_length=200),
    employee_id: Optional[str]  = Query(None, max_length=100),
    # BUG-007: pagination (matches hardware endpoint pattern)
    limit:       int            = Query(200, ge=1, le=2000),
    offset:      int            = Query(0,   ge=0),
    current_user: dict = Depends(get_current_user),
):
    conn = get_db()
    try:
        q = """
            SELECT a.*, h.name AS hardware_name, h.category AS hardware_category,
                   h.model AS hardware_model
            FROM assignments a
            LEFT JOIN hardware h ON a.hardware_id = h.id
            WHERE 1=1
        """
        p = []
        if hardware_id is not None:
            q += " AND a.hardware_id=%s"; p.append(hardware_id)
        if is_active is not None:
            q += " AND a.is_active=%s"; p.append(1 if is_active else 0)
        if department:
            q += " AND a.department LIKE %s"; p.append(f"%{department}%")
        if employee:
            q += " AND a.employee_name LIKE %s"; p.append(f"%{employee}%")
        if employee_id:
            q += " AND a.employee_id=%s"; p.append(employee_id)
        q += " ORDER BY a.assigned_date DESC, a.created_at DESC LIMIT %s OFFSET %s"
        p += [limit, offset]

        with conn.cursor() as cur:
            cur.execute(q, p)
            rows = cur.fetchall()
        return [fmt_row(r) for r in rows]
    finally:
        conn.close()


@router.post("/", response_model=AssignmentResponse, status_code=201)
def create_assignment(data: AssignmentCreate, request: Request,
                      current_user: dict = Depends(require_admin)):
    conn = get_db()
    try:
        # QA #19: row-level lock to prevent double-assign race condition
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM hardware WHERE id=%s FOR UPDATE", (data.hardware_id,))
            hw = cur.fetchone()

        if not hw:
            raise HTTPException(404, "Hardware item not found.")
        if hw["status"] != "Active":
            raise HTTPException(409, f"Cannot assign hardware with status '{hw['status']}'.")
        if hw["quantity_available"] < 1:
            raise HTTPException(409, f"No units available — all {hw['quantity_total']} are assigned.")

        # Business rule: assigned_date cannot be before purchase_date
        if hw["purchase_date"]:
            pd = hw["purchase_date"] if isinstance(hw["purchase_date"], date) \
                 else date.fromisoformat(str(hw["purchase_date"]))
            if date.fromisoformat(data.assigned_date) < pd:
                raise HTTPException(
                    422, f"Assigned date ({data.assigned_date}) cannot be before "
                         f"purchase date ({pd})."
                )

        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO assignments
                    (hardware_id,employee_name,employee_id,department,assigned_date,notes)
                VALUES (%s,%s,%s,%s,%s,%s)
            """, (data.hardware_id, data.employee_name, data.employee_id,
                  data.department, data.assigned_date, data.notes))
            assign_id = cur.lastrowid

            cur.execute("""
                UPDATE hardware
                SET quantity_available = quantity_available - 1,
                    quantity_assigned  = quantity_assigned  + 1
                WHERE id=%s
            """, (data.hardware_id,))

        ip, ua = get_client_info(request)
        log_audit(conn, current_user["sub"], "ASSIGN", "assignments", assign_id,
                  new_values=data.model_dump(), ip_address=ip, user_agent=ua)
        conn.commit()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT a.*, h.name AS hardware_name
                FROM assignments a LEFT JOIN hardware h ON a.hardware_id=h.id
                WHERE a.id=%s
            """, (assign_id,))
            row = cur.fetchone()
        return fmt_row(row)
    finally:
        conn.close()


# QA #12: optional returned_date
@router.put("/{assign_id}/return")
def return_assignment(assign_id: int, body: AssignmentReturn = None,
                      request: Request = None,
                      current_user: dict = Depends(require_admin)):
    body = body or AssignmentReturn()
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM assignments WHERE id=%s", (assign_id,))
            a = cur.fetchone()
        if not a:
            raise HTTPException(404, "Assignment not found.")
        if not a["is_active"]:
            raise HTTPException(409, "Assignment already returned.")

        ret_date = body.returned_date or str(date.today())
        # returned_date must be >= assigned_date
        if ret_date < str(a["assigned_date"]):
            raise HTTPException(422, "Returned date cannot be before assigned date.")

        with conn.cursor() as cur:
            cur.execute("""
                UPDATE assignments SET is_active=0, returned_date=%s WHERE id=%s
            """, (ret_date, assign_id))
            cur.execute("""
                UPDATE hardware
                SET quantity_available = quantity_available + 1,
                    quantity_assigned  = quantity_assigned  - 1
                WHERE id=%s
            """, (a["hardware_id"],))

        ip, ua = get_client_info(request) if request else ("", "")
        log_audit(conn, current_user["sub"], "RETURN", "assignments", assign_id,
                  old_values=serialise_for_audit(a), ip_address=ip, user_agent=ua)
        conn.commit()
        return {"message": "Hardware returned successfully.", "returned_date": ret_date}
    finally:
        conn.close()


@router.put("/{assign_id}", response_model=AssignmentResponse)
def update_assignment(assign_id: int, data: AssignmentUpdate, request: Request,
                      current_user: dict = Depends(require_admin)):
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM assignments WHERE id=%s", (assign_id,))
            old = cur.fetchone()
        if not old:
            raise HTTPException(404, "Assignment not found.")

        fields = {k: v for k, v in data.model_dump().items() if v is not None}
        if not fields:
            return fmt_row(old)

        set_clause, vals = safe_set_clause(fields, ASSIGNMENT_UPDATABLE)  # QA #5
        with conn.cursor() as cur:
            cur.execute(f"UPDATE assignments SET {set_clause} WHERE id=%s", (*vals, assign_id))

        ip, ua = get_client_info(request)
        log_audit(conn, current_user["sub"], "UPDATE", "assignments", assign_id,
                  old_values=serialise_for_audit(old), new_values=fields,
                  ip_address=ip, user_agent=ua)
        conn.commit()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT a.*, h.name AS hardware_name
                FROM assignments a LEFT JOIN hardware h ON a.hardware_id=h.id
                WHERE a.id=%s
            """, (assign_id,))
            row = cur.fetchone()
        return fmt_row(row)
    finally:
        conn.close()


@router.delete("/{assign_id}")
def delete_assignment(assign_id: int, request: Request,
                      current_user: dict = Depends(require_admin)):
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM assignments WHERE id=%s", (assign_id,))
            old = cur.fetchone()
        if not old:
            raise HTTPException(404, "Assignment not found.")

        # QA #6: if active, fix qty counters before deleting
        if old["is_active"]:
            raise HTTPException(
                409, "Cannot delete an active assignment — return the hardware first."
            )

        with conn.cursor() as cur:
            cur.execute("DELETE FROM assignments WHERE id=%s", (assign_id,))

        ip, ua = get_client_info(request)
        log_audit(conn, current_user["sub"], "DELETE", "assignments", assign_id,
                  old_values=serialise_for_audit(old), ip_address=ip, user_agent=ua)
        conn.commit()
        return {"message": "Assignment deleted."}
    finally:
        conn.close()

# ── Employee Profile — all devices for one employee ───────────────────────────
@router.get("/employee/{employee_id_param}")
def get_employee_profile(
    employee_id_param: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Return a summary of all hardware assigned to a given employee.
    First queries by employee_id; if no results found, falls back to employee_name
    (case-insensitive) so employees without an ID are still reachable.
    """
    conn = get_db()
    try:
        _ASSIGNMENT_COLS = """
            SELECT
                a.id            AS assignment_id,
                a.hardware_id,
                a.employee_name,
                a.employee_id,
                a.department,
                a.assigned_date,
                a.returned_date,
                a.is_active,
                a.notes         AS assignment_notes,
                h.name          AS hardware_name,
                h.category      AS hardware_category,
                h.model         AS hardware_model,
                h.serial_number AS hardware_serial,
                h.status        AS hardware_status
            FROM assignments a
            LEFT JOIN hardware h ON h.id = a.hardware_id
        """

        with conn.cursor() as cur:
            # Primary: match by employee_id
            cur.execute(
                _ASSIGNMENT_COLS + "WHERE a.employee_id = %s ORDER BY a.is_active DESC, a.assigned_date DESC",
                (employee_id_param,),
            )
            rows = [fmt_row(r) for r in cur.fetchall()]

            # BUG-012: fallback to employee_name (case-insensitive) when no ID match
            if not rows:
                cur.execute(
                    _ASSIGNMENT_COLS + "WHERE LOWER(a.employee_name) = LOWER(%s) ORDER BY a.is_active DESC, a.assigned_date DESC",
                    (employee_id_param,),
                )
                rows = [fmt_row(r) for r in cur.fetchall()]

        if not rows:
            raise HTTPException(
                404,
                f"No assignments found for employee ID or name '{employee_id_param}'.",
            )

        first = rows[0]
        active_devices   = [r for r in rows if r["is_active"]]
        returned_devices = [r for r in rows if not r["is_active"]]

        return {
            "employee_id":       first["employee_id"],
            "employee_name":     first["employee_name"],
            "department":        first["department"],
            "total_assigned":    len(rows),
            "currently_holding": len(active_devices),
            "total_returned":    len(returned_devices),
            "active_devices":    active_devices,
            "history":           returned_devices,
        }
    finally:
        conn.close()
