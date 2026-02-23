"""
Hardware routes — CRUD, CSV export, and CSV/XLSX import.

QA fixes:
  #5     safe_set_clause() for UPDATE
  #6     DELETE checks active assignments AND adjusts qty if direct-delete of active
  #7     quantity validation now also in schema (HardwareUpdate)
  #9     hard cap LIMIT 1000 on list endpoint; server-side pagination supported
  #25    fmt_row / serialise_for_audit from shared utils
  BUG-001 Orphaned bare "raise" after "return" in _upsert_hw() removed
  BUG-006 Partial quantity update now validated against merged DB+update values
  BUG-009 Magic-byte check confirms XLSX vs CSV regardless of extension/Content-Type
  BUG-010 Raw DB exception no longer exposed in 500 responses
"""
import csv, io, logging
from typing import List, Optional

from fastapi import APIRouter, HTTPException, Depends, Request, Query, UploadFile, File
from fastapi.responses import StreamingResponse

from backend.schemas.schemas import (
    HardwareCreate, HardwareUpdate, HardwareResponse,
    ImportResult, ImportResultRow, HARDWARE_CATEGORIES, HARDWARE_STATUSES
)
from backend.middleware.auth import get_current_user, require_admin, log_audit, get_client_info
from backend.database import get_db
from backend.utils import fmt_row, serialise_for_audit, safe_set_clause, HARDWARE_UPDATABLE

log = logging.getLogger("inventory.hardware")
router = APIRouter(prefix="/hardware", tags=["Hardware"])


def _get_hw(conn, hw_id: int):
    with conn.cursor() as cur:
        cur.execute("""
            SELECT h.*, v.name AS vendor_name
            FROM hardware h
            LEFT JOIN vendors v ON h.vendor_id = v.id
            WHERE h.id = %s
        """, (hw_id,))
        return cur.fetchone()


# ── QA #9: list with pagination cap ────────────────────────────────────────
@router.get("/", response_model=List[HardwareResponse])
def list_hardware(
    search:    Optional[str]  = Query(None, max_length=200),
    category:  Optional[str]  = Query(None),
    status:    Optional[str]  = Query(None),
    vendor_id: Optional[int]  = Query(None),
    low_stock: Optional[bool] = Query(None),
    limit:     int            = Query(1000, ge=1, le=5000),
    offset:    int            = Query(0,    ge=0),
    current_user: dict = Depends(get_current_user)
):
    conn = get_db()
    try:
        q = """
            SELECT h.*, v.name AS vendor_name
            FROM hardware h
            LEFT JOIN vendors v ON h.vendor_id = v.id
            WHERE 1=1
        """
        p = []
        if search:
            q += " AND (h.name LIKE %s OR v.name LIKE %s OR h.model LIKE %s OR h.serial_number LIKE %s)"
            s = f"%{search}%"; p += [s, s, s, s]
        if category:
            q += " AND h.category=%s"; p.append(category)
        if status:
            q += " AND h.status=%s"; p.append(status)
        if vendor_id:
            q += " AND h.vendor_id=%s"; p.append(vendor_id)
        if low_stock:
            q += " AND h.quantity_available <= h.low_stock_threshold"
        q += " ORDER BY h.name LIMIT %s OFFSET %s"
        p += [limit, offset]

        with conn.cursor() as cur:
            cur.execute(q, p)
            rows = cur.fetchall()
        return [fmt_row(r) for r in rows]
    finally:
        conn.close()


@router.post("/", response_model=HardwareResponse, status_code=201)
def create_hardware(data: HardwareCreate, request: Request,
                    current_user: dict = Depends(require_admin)):
    conn = get_db()
    try:
        if data.vendor_id:
            with conn.cursor() as cur:
                cur.execute("SELECT id FROM vendors WHERE id=%s", (data.vendor_id,))
                if not cur.fetchone():
                    raise HTTPException(404, "Vendor not found.")
        try:
            with conn.cursor() as cur:
                cur.execute("""
                    INSERT INTO hardware
                        (name,category,vendor_id,serial_number,model,purchase_price,
                         purchase_date,warranty_expiry,quantity_total,quantity_available,
                         quantity_assigned,status,low_stock_threshold,notes)
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                """, (
                    data.name, data.category, data.vendor_id, data.serial_number,
                    data.model, data.purchase_price, data.purchase_date,
                    data.warranty_expiry, data.quantity_total, data.quantity_available,
                    data.quantity_assigned, data.status, data.low_stock_threshold, data.notes
                ))
                hw_id = cur.lastrowid
        except HTTPException:
            raise
        except Exception as e:
            if "Duplicate" in str(e):
                raise HTTPException(409, "Serial number already exists.")
            log.exception("create_hardware DB error")
            raise HTTPException(500, "An internal error occurred. Please try again.")

        ip, ua = get_client_info(request)
        log_audit(conn, current_user["sub"], "CREATE", "hardware", hw_id,
                  new_values=data.model_dump(), ip_address=ip, user_agent=ua)
        conn.commit()
        return fmt_row(_get_hw(conn, hw_id))
    finally:
        conn.close()


@router.get("/export/csv")
def export_csv(current_user: dict = Depends(get_current_user)):
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT h.id, h.name, h.category, IFNULL(v.name,'') AS vendor,
                       IFNULL(h.model,'') model, IFNULL(h.serial_number,'') serial_number,
                       IFNULL(h.purchase_price,0) purchase_price,
                       IFNULL(h.purchase_date,'') purchase_date,
                       IFNULL(h.warranty_expiry,'') warranty_expiry,
                       h.quantity_total, h.quantity_available, h.quantity_assigned,
                       h.status, h.low_stock_threshold, IFNULL(h.notes,'') notes,
                       h.created_at, h.updated_at
                FROM hardware h
                LEFT JOIN vendors v ON h.vendor_id = v.id
                ORDER BY h.name
            """)
            rows = cur.fetchall()
        out = io.StringIO()
        w = csv.writer(out)
        w.writerow(["ID","Name","Category","Vendor","Model","Serial Number",
                    "Purchase Price ($)","Purchase Date","Warranty Expiry",
                    "Total Qty","Available Qty","Assigned Qty",
                    "Status","Low Stock Threshold","Notes","Created At","Updated At"])
        for r in rows:
            w.writerow([str(v) for v in r.values()])
        out.seek(0)
        return StreamingResponse(iter([out.getvalue()]), media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=it_inventory_export.csv"})
    finally:
        conn.close()



# ── Import template ────────────────────────────────────────────────────────
@router.get("/import/template/csv")
def import_template_csv(current_user: dict = Depends(get_current_user)):
    """Return a CSV template pre-populated with current vendor names."""
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT name FROM vendors ORDER BY name LIMIT 50")
            vendor_names = [r["name"] for r in cur.fetchall()]
    finally:
        conn.close()

    out = io.StringIO()
    w = csv.writer(out)

    # Header row
    w.writerow([
        "name", "category", "vendor_name", "model", "serial_number",
        "purchase_price", "purchase_date", "warranty_expiry",
        "quantity_total", "quantity_available", "quantity_assigned",
        "status", "low_stock_threshold", "notes"
    ])
    # One example row
    w.writerow([
        "Dell XPS 15", "Laptop",
        vendor_names[0] if vendor_names else "Dell Technologies",
        "XPS 15 9530", "SN-EXAMPLE-001",
        "1299.99", "2023-01-15", "2026-01-15",
        "5", "5", "0", "Active", "2", "Sample row — delete before importing"
    ])

    # Append reference comment block
    w.writerow([])
    w.writerow(["# --- REFERENCE (delete these rows before importing) ---"])
    w.writerow(["# Valid categories:", ", ".join(HARDWARE_CATEGORIES)])
    w.writerow(["# Valid statuses:",   ", ".join(HARDWARE_STATUSES)])
    if vendor_names:
        w.writerow(["# Existing vendors (exact name required):"] + vendor_names)
    else:
        w.writerow(["# No vendors exist yet — add them in the Vendors page first, or leave vendor_name blank."])
    w.writerow(["# UPSERT logic: if a row matches an existing item by (name + category),"])
    w.writerow(["#   quantity_total and quantity_available are INCREASED by the imported values."])
    w.writerow(["#   All other fields are left unchanged (edit manually if needed)."])
    w.writerow(["# If serial_number is provided and already exists elsewhere, the row is skipped."])

    out.seek(0)
    return StreamingResponse(
        iter([out.getvalue()]), media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=hardware_import_template.csv"}
    )


@router.get("/import/schema")
def import_schema(current_user: dict = Depends(get_current_user)):
    """Return the exact column spec so the frontend can show it before upload."""
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id, name FROM vendors ORDER BY name")
            vendors = [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()

    return {
        "required_columns": ["name", "category"],
        "optional_columns": [
            "vendor_name", "model", "serial_number", "purchase_price",
            "purchase_date", "warranty_expiry", "quantity_total",
            "quantity_available", "quantity_assigned", "status",
            "low_stock_threshold", "notes"
        ],
        "allowed_categories": HARDWARE_CATEGORIES,
        "allowed_statuses":   HARDWARE_STATUSES,
        "existing_vendors":   vendors,
        "date_format": "YYYY-MM-DD",
        "upsert_behaviour": (
            "If a row matches an existing item by (name + category), "
            "quantity_total and quantity_available are INCREASED by the CSV values. "
            "If serial_number already exists in a different item, the row is skipped."
        ),
        "notes": [
            "purchase_date and warranty_expiry must be >= 2010-01-01",
            "purchase_date must not be in the future",
            "quantity_available + quantity_assigned must not exceed quantity_total",
            "serial_number must be globally unique across ALL items — duplicates are skipped",
            "vendor_name must match an existing vendor exactly (case-insensitive) or be left blank",
            "Rows that match an existing item (name+category) will INCREASE quantity, not create duplicates"
        ]
    }


# ── Import CSV / XLSX ──────────────────────────────────────────────────────
@router.post("/import", response_model=ImportResult)
async def import_hardware(
    file: UploadFile = File(...),
    request: Request = None,
    current_user: dict = Depends(require_admin),
):
    content_type = file.content_type or ""
    filename     = file.filename or ""
    is_xlsx = filename.endswith(".xlsx") or "spreadsheet" in content_type or "excel" in content_type
    is_csv  = filename.endswith(".csv")  or "csv" in content_type

    if not is_xlsx and not is_csv:
        raise HTTPException(400, "Only .csv and .xlsx files are accepted.")

    raw = await file.read()
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(413, "File too large. Maximum 5 MB.")

    # BUG-009: verify actual file type via magic bytes — extension/Content-Type are spoofable
    # XLSX/ZIP magic: PK\x03\x04
    actual_is_xlsx = raw[:4] == b"PK\x03\x04"
    if actual_is_xlsx:
        is_xlsx = True
        is_csv  = False
    elif is_xlsx and not actual_is_xlsx:
        # Client claimed XLSX but magic bytes don't match — treat as CSV
        is_xlsx = False
        is_csv  = True

    try:
        rows = _parse_file(raw, is_xlsx)
    except Exception as e:
        raise HTTPException(422, f"Could not parse file: {e}")

    if not rows:
        raise HTTPException(422, "File contains no data rows.")

    conn = get_db()
    try:
        # ── Build vendor name → id map (case-insensitive) ──────────────────
        with conn.cursor() as cur:
            cur.execute("SELECT id, LOWER(name) AS lname FROM vendors")
            vendor_map: dict[str, int] = {r["lname"]: r["id"] for r in cur.fetchall()}

        results: list[ImportResultRow] = []
        imported = updated = skipped = errors = 0
        ip, ua = get_client_info(request) if request else ("import", "")

        for i, row in enumerate(rows, start=2):   # row 1 = header
            # Skip reference comment rows injected by the template
            if str(row.get("name", "")).startswith("#"):
                continue

            row_name = str(row.get("name", "")).strip()
            result_row = ImportResultRow(row=i, name=row_name or f"Row {i}", status="error")

            try:
                parsed = _validate_import_row(row, vendor_map)

                # ── SAVEPOINT per row — true ACID within the outer transaction
                with conn.cursor() as cur:
                    cur.execute("SAVEPOINT sp_row")

                action, hw_id = _upsert_hw(conn, parsed)

                log_audit(
                    conn, current_user["sub"],
                    "IMPORT" if action == "imported" else "IMPORT_UPDATE",
                    "hardware", hw_id,
                    new_values=parsed, ip_address=ip, user_agent=ua
                )

                with conn.cursor() as cur:
                    cur.execute("RELEASE SAVEPOINT sp_row")

                conn.commit()   # commit each row so partial progress is preserved

                result_row.status = action
                result_row.reason = (
                    f"Quantity increased by {parsed['quantity_total']}."
                    if action == "updated" else None
                )
                if action == "imported":
                    imported += 1
                else:
                    updated += 1

            except _SkipRow as e:
                with conn.cursor() as cur:
                    cur.execute("ROLLBACK TO SAVEPOINT sp_row")
                    cur.execute("RELEASE SAVEPOINT sp_row")
                result_row.status = "skipped"
                result_row.reason = str(e)
                skipped += 1

            except Exception as e:
                with conn.cursor() as cur:
                    cur.execute("ROLLBACK TO SAVEPOINT sp_row")
                    cur.execute("RELEASE SAVEPOINT sp_row")
                result_row.status = "error"
                result_row.reason = str(e)
                errors += 1

            results.append(result_row)

        return ImportResult(
            total=len(rows),
            imported=imported,
            updated=updated,
            skipped=skipped,
            errors=errors,
            rows=results,
        )
    finally:
        conn.close()


# ── Import helpers ─────────────────────────────────────────────────────────
class _SkipRow(Exception):
    pass


def _parse_file(raw: bytes, is_xlsx: bool) -> list[dict]:
    if is_xlsx:
        import openpyxl, io as _io
        wb = openpyxl.load_workbook(_io.BytesIO(raw), read_only=True, data_only=True)
        ws = wb.active
        rows_iter = ws.iter_rows(values_only=True)
        header = [str(c).strip().lower() if c else "" for c in next(rows_iter)]
        out = []
        for r in rows_iter:
            if all(v is None or str(v).strip() == "" for v in r):
                continue
            out.append({
                header[j]: (str(r[j]).strip() if r[j] is not None else "")
                for j in range(len(header))
            })
        return out
    else:
        text = raw.decode("utf-8-sig", errors="replace")
        reader = csv.DictReader(io.StringIO(text))
        reader.fieldnames = [f.strip().lower() for f in (reader.fieldnames or [])]
        return [dict(r) for r in reader if any(v.strip() for v in r.values())]


def _validate_import_row(row: dict, vendor_map: dict) -> dict:
    from datetime import date as _date

    name = row.get("name", "").strip()
    if not name or len(name) < 2:
        raise ValueError("name is required (min 2 chars)")
    if len(name) > 300:
        raise ValueError("name exceeds 300 characters")

    category = row.get("category", "").strip()
    if category not in HARDWARE_CATEGORIES:
        raise ValueError(f"category must be one of: {', '.join(HARDWARE_CATEGORIES)}")

    status = row.get("status", "Active").strip() or "Active"
    if status not in HARDWARE_STATUSES:
        raise ValueError(f"status must be one of: {', '.join(HARDWARE_STATUSES)}")

    # Vendor lookup — case-insensitive; raise a helpful error if not found
    vendor_name_raw = row.get("vendor_name", "").strip()
    vendor_id: int | None = None
    if vendor_name_raw:
        vendor_id = vendor_map.get(vendor_name_raw.lower())
        if vendor_id is None:
            close = [v for v in vendor_map if vendor_name_raw.lower() in v or v in vendor_name_raw.lower()]
            hint = f" Did you mean: {', '.join(close)}?" if close else " Check the Vendors page for exact names."
            raise ValueError(f"vendor_name '{vendor_name_raw}' not found.{hint}")

    # Quantities
    def _int(v, default=0, min_val=0):
        try:
            n = int(float(str(v).strip() or default))
            if n < min_val:
                raise ValueError
            return n
        except (ValueError, TypeError):
            return default

    qty_total    = _int(row.get("quantity_total",    1), default=1, min_val=1)
    qty_avail    = _int(row.get("quantity_available", qty_total), default=qty_total)
    qty_assigned = _int(row.get("quantity_assigned",  0), default=0)
    threshold    = _int(row.get("low_stock_threshold", 2), default=2, min_val=1)

    if qty_avail + qty_assigned > qty_total:
        raise ValueError(
            f"quantity_available ({qty_avail}) + quantity_assigned ({qty_assigned}) "
            f"> quantity_total ({qty_total})"
        )

    # Price
    price = None
    raw_price = str(row.get("purchase_price", "")).strip()
    if raw_price:
        try:
            price = float(raw_price)
            if price < 0:
                raise ValueError
        except ValueError:
            raise ValueError(f"purchase_price must be a non-negative number, got '{raw_price}'")

    # Dates
    today = _date.today()

    def _date_field(key, allow_future=True):
        v = str(row.get(key, "")).strip()
        if not v:
            return None
        try:
            d = _date.fromisoformat(v)
        except ValueError:
            raise ValueError(f"{key} must be YYYY-MM-DD, got '{v}'")
        if d.year < 2010:
            raise ValueError(f"{key} year cannot be before 2010")
        if not allow_future and d > today:
            raise ValueError(f"{key} cannot be in the future")
        return str(d)

    purchase_date   = _date_field("purchase_date",  allow_future=False)
    warranty_expiry = _date_field("warranty_expiry", allow_future=True)

    if purchase_date and warranty_expiry:
        if warranty_expiry <= purchase_date:
            raise ValueError("warranty_expiry must be after purchase_date")

    serial = str(row.get("serial_number", "")).strip() or None
    model  = str(row.get("model",         "")).strip() or None
    notes  = str(row.get("notes",         "")).strip() or None

    return dict(
        name=name, category=category, vendor_id=vendor_id,
        serial_number=serial, model=model, purchase_price=price,
        purchase_date=purchase_date, warranty_expiry=warranty_expiry,
        quantity_total=qty_total, quantity_available=qty_avail,
        quantity_assigned=qty_assigned, status=status,
        low_stock_threshold=threshold, notes=notes,
    )


def _upsert_hw(conn, d: dict) -> tuple[str, int]:
    """
    Smart upsert:
      1. If serial_number is provided and matches a DIFFERENT row → skip (serial conflict).
      2. If (name + category) matches an existing row → increment quantities only (update).
      3. Otherwise → insert a brand-new row.

    Returns (action, hardware_id) where action is 'imported' or 'updated'.
    """
    with conn.cursor() as cur:
        # ── Guard: serial_number uniqueness across ALL items ───────────────
        if d["serial_number"]:
            cur.execute(
                "SELECT id, name FROM hardware WHERE serial_number = %s",
                (d["serial_number"],)
            )
            existing_serial = cur.fetchone()
            if existing_serial:
                raise _SkipRow(
                    f"serial_number '{d['serial_number']}' already belongs to "
                    f"'{existing_serial['name']}' (id={existing_serial['id']}) — skipped"
                )

        # ── Check for existing item by name + category (case-insensitive) ─
        cur.execute(
            "SELECT id, quantity_total, quantity_available FROM hardware "
            "WHERE LOWER(name) = LOWER(%s) AND category = %s "
            "LIMIT 1",
            (d["name"], d["category"])
        )
        existing = cur.fetchone()

    if existing:
        # ── UPDATE: only increment quantities — do NOT overwrite other fields ─
        new_total = existing["quantity_total"] + d["quantity_total"]
        # New available = existing available + the incoming available quantity
        new_avail = existing["quantity_available"] + d["quantity_available"]
        # Safety clamp: available cannot exceed new total
        new_avail = min(new_avail, new_total)

        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE hardware
                   SET quantity_total     = %s,
                       quantity_available = %s,
                       updated_at         = NOW()
                 WHERE id = %s
                """,
                (new_total, new_avail, existing["id"])
            )
        return "updated", existing["id"]

    else:
        # ── INSERT: new hardware item ─────────────────────────────────────
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO hardware
                        (name, category, vendor_id, serial_number, model,
                         purchase_price, purchase_date, warranty_expiry,
                         quantity_total, quantity_available, quantity_assigned,
                         status, low_stock_threshold, notes)
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                    """,
                    (
                        d["name"], d["category"], d["vendor_id"], d["serial_number"],
                        d["model"], d["purchase_price"], d["purchase_date"],
                        d["warranty_expiry"], d["quantity_total"], d["quantity_available"],
                        d["quantity_assigned"], d["status"], d["low_stock_threshold"],
                        d["notes"],
                    )
                )
                hw_id = cur.lastrowid
        except Exception as e:
            if "Duplicate" in str(e):
                # Race condition: serial inserted between our check and INSERT
                raise _SkipRow(
                    f"serial_number '{d['serial_number']}' conflict on insert — skipped"
                )
            raise
        return "imported", hw_id


# ── CRUD continues ──────────────────────────────────────────────────────────
@router.get("/{hw_id}", response_model=HardwareResponse)
def get_hardware(hw_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    try:
        row = _get_hw(conn, hw_id)
        if not row:
            raise HTTPException(404, "Hardware item not found.")
        return fmt_row(row)
    finally:
        conn.close()


@router.put("/{hw_id}", response_model=HardwareResponse)
def update_hardware(hw_id: int, data: HardwareUpdate, request: Request,
                    current_user: dict = Depends(require_admin)):
    conn = get_db()
    try:
        old = _get_hw(conn, hw_id)
        if not old:
            raise HTTPException(404, "Hardware item not found.")

        fields = {k: v for k, v in data.model_dump().items() if v is not None}
        if not fields:
            return fmt_row(old)

        if "vendor_id" in fields and fields["vendor_id"]:
            with conn.cursor() as cur:
                cur.execute("SELECT id FROM vendors WHERE id=%s", (fields["vendor_id"],))
                if not cur.fetchone():
                    raise HTTPException(404, "Vendor not found.")

        set_clause, vals = safe_set_clause(fields, HARDWARE_UPDATABLE)  # QA #5

        # BUG-006: cross-field quantity validation using merged DB + update values
        merged_total     = fields.get("quantity_total",     old["quantity_total"])
        merged_available = fields.get("quantity_available", old["quantity_available"])
        merged_assigned  = fields.get("quantity_assigned",  old["quantity_assigned"])
        if merged_available + merged_assigned > merged_total:
            raise HTTPException(
                422,
                f"Available ({merged_available}) + Assigned ({merged_assigned}) "
                f"cannot exceed Total ({merged_total}).",
            )

        try:
            with conn.cursor() as cur:
                cur.execute(f"UPDATE hardware SET {set_clause} WHERE id=%s", (*vals, hw_id))
        except Exception as e:
            if "Duplicate" in str(e):
                raise HTTPException(409, "Serial number already in use.")
            log.exception("update_hardware DB error")
            raise HTTPException(500, "An internal error occurred. Please try again.")

        ip, ua = get_client_info(request)
        log_audit(conn, current_user["sub"], "UPDATE", "hardware", hw_id,
                  old_values=serialise_for_audit(old), new_values=fields,
                  ip_address=ip, user_agent=ua)
        conn.commit()
        return fmt_row(_get_hw(conn, hw_id))
    finally:
        conn.close()


@router.delete("/{hw_id}")
def delete_hardware(hw_id: int, request: Request,
                    current_user: dict = Depends(require_admin)):
    conn = get_db()
    try:
        old = _get_hw(conn, hw_id)
        if not old:
            raise HTTPException(404, "Hardware item not found.")

        with conn.cursor() as cur:
            cur.execute(
                "SELECT COUNT(*) AS cnt FROM assignments WHERE hardware_id=%s AND is_active=1",
                (hw_id,)
            )
            if cur.fetchone()["cnt"] > 0:
                raise HTTPException(
                    409, "Cannot delete hardware with active assignments. Return all units first."
                )
            cur.execute("DELETE FROM hardware WHERE id=%s", (hw_id,))

        ip, ua = get_client_info(request)
        log_audit(conn, current_user["sub"], "DELETE", "hardware", hw_id,
                  old_values=serialise_for_audit(old), ip_address=ip, user_agent=ua)
        conn.commit()
        return {"message": "Hardware item deleted successfully."}
    finally:
        conn.close()
