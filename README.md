# 🖥️ IT Inventory Management System — Professional Edition

**Stack:** FastAPI · MySQL · Vanilla HTML/CSS/JS (no framework deps)

---

## 📁 Folder Structure

```
it-inventory-pro/
├── main.py                          # FastAPI app — serves API + static frontend
├── requirements.txt
├── config/
│   └── .env.example                 # Copy to .env and fill in credentials
│
├── backend/
│   ├── database.py                  # MySQL connection pool + schema init
│   ├── middleware/
│   │   └── auth.py                  # JWT auth, password hashing, audit logger
│   ├── routes/
│   │   ├── auth.py                  # Login, /me, change-password
│   │   ├── hardware.py              # CRUD + CSV export
│   │   ├── vendors.py               # CRUD
│   │   ├── assignments.py           # Assign / Return / CRUD
│   │   └── dashboard.py             # Stats + Audit log
│   └── schemas/
│       └── schemas.py               # Pydantic v2 models with full validation
│
├── frontend/
│   ├── index.html                   # Single-page app shell
│   └── static/
│       ├── css/main.css             # Dark theme, responsive
│       └── js/
│           ├── api.js               # Fetch wrapper with auth headers
│           ├── utils.js             # Validators, toasts, modal helpers
│           ├── app.js               # Routing, login, sidebar
│           └── pages/
│               ├── dashboard.js
│               ├── hardware.js
│               ├── assignments.js
│               ├── vendors.js
│               └── audit.js
│
└── scripts/
    ├── mysql_setup.sql              # Create DB + user
    ├── seed_data.py                 # Load realistic sample data
```

---

## ⚡ Quick Start

### Step 1 — Prerequisites

| Tool       | Version  |
|------------|----------|
| Python     | 3.10+    |
| MySQL      | 8.0+     |

### Step 2 — MySQL Setup

```bash
# Run once to create the database and user
mysql -u root -p < scripts/mysql_setup.sql
```

### Step 3 — Configure Environment

```bash
cp config/.env.example config/.env
# Edit config/.env with your MySQL credentials:
#   DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD
```

### Step 4 — Install Python Dependencies

```bash
pip install -r requirements.txt
```

### Step 5 — Start the Server

```bash
# From the it-inventory-pro/ root directory
uvicorn main:app --reload --port 8000
```

> The FastAPI server **serves both the API and the frontend** from a single process.

### Step 6 — Open the App

Go to **http://localhost:8000**

Interactive API docs: **http://localhost:8000/api/docs**

### Step 7 — (Optional) Load Sample Data

```bash
python scripts/seed_data.py
```

---

## 🔐 Default Login

| Username | Password   |
|----------|------------|
| `admin`  | `Admin@123` |

> ⚠️ Change the password on first login via the sidebar → **Change Password**.

---

## ✅ QA — Validation Rules

### Date Validations
| Field | Rule |
|-------|------|
| Purchase Date | Year ≥ 2010, cannot be in the future |
| Warranty Expiry | Year ≥ 2010, must be after purchase date |
| Assigned Date | Year ≥ 2010, cannot be in the future, cannot be before hardware purchase date |
| Returned Date | Must be ≥ assigned date (DB constraint) |

### Quantity Validations
| Rule | Detail |
|------|--------|
| Available + Assigned ≤ Total | Enforced in Pydantic and DB |
| Cannot go negative | DB CHECK constraint |
| Cannot assign if status ≠ Active | API-level check |
| Cannot assign if no units available | API-level check |
| Cannot delete hardware with active assignments | API-level guard |
| Cannot delete active assignment | Must return first |

### Field Validations
| Field | Rules |
|-------|-------|
| Vendor name | 2–200 chars, unique |
| Email | RFC-5322 pattern, lowercased |
| Phone | 7–15 digits (ignoring +, spaces, dashes) |
| Password | Min 8 chars, 1 uppercase, 1 digit, 1 special character |
| Hardware name | 2–300 chars |
| Serial number | Globally unique |
| Purchase price | ≥ 0 |

---

## 🌐 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/login` | Login → JWT token |
| GET  | `/api/auth/me` | Current user info |
| POST | `/api/auth/change-password` | Change own password |
| GET  | `/api/vendors/` | List all vendors |
| POST | `/api/vendors/` | Create vendor |
| GET/PUT/DELETE | `/api/vendors/{id}` | Get / update / delete |
| GET  | `/api/hardware/` | List + search + filter hardware |
| POST | `/api/hardware/` | Create hardware |
| GET  | `/api/hardware/export/csv` | Download CSV |
| GET/PUT/DELETE | `/api/hardware/{id}` | Get / update / delete |
| GET  | `/api/assignments/` | List assignments |
| POST | `/api/assignments/` | Create assignment |
| PUT  | `/api/assignments/{id}/return` | Return hardware |
| PUT/DELETE | `/api/assignments/{id}` | Update / delete |
| GET  | `/api/dashboard` | Dashboard statistics |
| GET  | `/api/audit-logs` | Audit trail |

---

## 🔒 Production Checklist

- [ ] Set a strong random `SECRET_KEY` in `.env`
- [ ] Create a dedicated MySQL user (`mysql_setup.sql`)
- [ ] Change the default admin password
- [ ] Restrict `allow_origins` in `main.py` to your domain
- [ ] Run behind nginx with HTTPS (Let's Encrypt)
- [ ] Set `APP_ENV=production` in `.env`
- [ ] Enable MySQL binary logging for point-in-time recovery
- [ ] Schedule regular DB backups (`mysqldump`)

---

## 🗄️ Database Schema

```
vendors          hardware            assignments
────────         ────────────        ────────────────
id               id                  id
name *(unique)   name                hardware_id → hardware.id
contact_person   category            employee_name
email            vendor_id → vendors employee_id
phone            serial_number       department
address          model               assigned_date
created_at       purchase_price      returned_date
updated_at       purchase_date       is_active
                 warranty_expiry     notes
                 quantity_total      created_at
                 quantity_available  updated_at
                 quantity_assigned
                 status
                 low_stock_threshold
                 notes
                 created_at
                 updated_at

users            audit_logs
─────            ──────────
id               id
username         username
password_hash    action
full_name        table_name
role             record_id
is_active        old_values (JSON)
last_login       new_values (JSON)
created_at       ip_address
updated_at       user_agent
                 created_at
```
