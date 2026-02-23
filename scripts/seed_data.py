"""
MySQL Seed Data Script
Run: python scripts/seed_data.py

Populates the database with realistic sample data.
"""
import sys, os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend.database import init_db, get_db
from datetime import date

def seed():
    init_db()
    conn = get_db()
    cur  = conn.cursor()

    print("Seeding vendors…")
    vendors = [
        ("Dell Technologies", "James Carter",   "jcarter@dell.com",    "+1-800-624-9897", "Round Rock, TX, USA"),
        ("HP Inc.",           "Sarah Johnson",  "sjohnson@hp.com",     "+1-800-334-5144", "Palo Alto, CA, USA"),
        ("Cisco Systems",     "Mike Davis",     "mdavis@cisco.com",    "+1-800-553-6387", "San Jose, CA, USA"),
        ("Lenovo Group",      "Amy Chen",       "achen@lenovo.com",    "+1-855-253-6686", "Morrisville, NC, USA"),
        ("Samsung Electronics","Tom Lee",       "tlee@samsung.com",    "+1-800-726-7864", "Ridgefield Park, NJ, USA"),
    ]
    for v in vendors:
        cur.execute("""
            INSERT IGNORE INTO vendors (name, contact_person, email, phone, address)
            VALUES (%s,%s,%s,%s,%s)""", v)
    conn.commit()

    cur.execute("SELECT id, name FROM vendors")
    vmap = {r["name"]: r["id"] for r in cur.fetchall()}

    print("Seeding hardware…")
    hardware = [
        ("Dell XPS 15 Laptop",       "Laptop",  vmap["Dell Technologies"], "SN-DELL-XPS-001", "XPS 15 9530",         1299.99, "2023-03-10", "2026-03-10",  10, 6, 4, "Active",  2),
        ("HP EliteBook 840 G10",     "Laptop",  vmap["HP Inc."],           "SN-HP-EB-001",    "EliteBook 840 G10",   1099.99, "2023-06-01", "2026-06-01",   8, 4, 4, "Active",  2),
        ("Lenovo ThinkPad X1 Carbon","Laptop",  vmap["Lenovo Group"],      "SN-LEN-TP-001",   "ThinkPad X1 Carbon",  1450.00, "2022-11-20", "2025-11-20",   5, 2, 3, "Active",  2),
        ("Dell OptiPlex 7090",       "Desktop", vmap["Dell Technologies"], "SN-DELL-OPT-001", "OptiPlex 7090",        799.99, "2023-01-15", "2026-01-15",   6, 4, 2, "Active",  2),
        ("Lenovo ThinkCentre M90q",  "Desktop", vmap["Lenovo Group"],      "SN-LEN-TC-001",   "ThinkCentre M90q",    699.00, "2024-02-10", "2027-02-10",   4, 4, 0, "Active",  2),
        ("Cisco Catalyst 2960-X",    "Switch",  vmap["Cisco Systems"],     "SN-CSCO-SW-001",  "Catalyst 2960-X",    3500.00, "2021-06-15", "2024-06-15",   3, 1, 2, "Active",  1),
        ("Cisco ISR 4331 Router",    "Router",  vmap["Cisco Systems"],     "SN-CSCO-RT-001",  "ISR 4331",           4200.00, "2021-08-01", "2024-08-01",   2, 1, 1, "Active",  1),
        ("Samsung 27\" Monitor",     "Monitor", vmap["Samsung Electronics"],"SN-SAM-MON-001", "Odyssey G5 27\"",     349.99, "2023-09-01", "2026-09-01",  15, 7, 8, "Active",  3),
        ("HP LaserJet Pro M404n",    "Printer", vmap["HP Inc."],           "SN-HP-PRT-001",   "LaserJet Pro M404n",  399.99, "2022-07-15", "2025-07-15",   4, 3, 1, "Active",  1),
        ("Dell PowerEdge R740",      "Server",  vmap["Dell Technologies"], "SN-DELL-SRV-001", "PowerEdge R740",     8999.00, "2021-01-01", "2026-01-01",   2, 1, 1, "Active",  1),
        ("HP UPS R3000",             "UPS",     vmap["HP Inc."],           "SN-HP-UPS-001",   "R3000 G5",            899.00, "2022-03-20", "2025-03-20",   3, 3, 0, "Active",  1),
        ("Lenovo ThinkPad Dock",     "Other",   vmap["Lenovo Group"],      "SN-LEN-DK-001",   "ThinkPad Thunderbolt",179.00, "2023-04-05", "2026-04-05",   8, 5, 3, "Active",  2),
    ]
    for h in hardware:
        cur.execute("""
            INSERT IGNORE INTO hardware
                (name,category,vendor_id,serial_number,model,purchase_price,
                 purchase_date,warranty_expiry,quantity_total,quantity_available,
                 quantity_assigned,status,low_stock_threshold)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""", h)
    conn.commit()

    cur.execute("SELECT id, name FROM hardware")
    hmap = {r["name"]: r["id"] for r in cur.fetchall()}

    print("Seeding assignments…")
    assignments = [
        (hmap["Dell XPS 15 Laptop"],        "Alice Johnson",  "EMP001", "Engineering",     "2023-04-01"),
        (hmap["Dell XPS 15 Laptop"],        "Bob Smith",      "EMP002", "Engineering",     "2023-05-15"),
        (hmap["Dell XPS 15 Laptop"],        "Carol White",    "EMP003", "Marketing",       "2023-07-10"),
        (hmap["Dell XPS 15 Laptop"],        "David Brown",    "EMP004", "Finance",         "2024-01-20"),
        (hmap["HP EliteBook 840 G10"],      "Eve Davis",      "EMP005", "HR",              "2023-07-01"),
        (hmap["HP EliteBook 840 G10"],      "Frank Miller",   "EMP006", "Finance",         "2023-08-01"),
        (hmap["HP EliteBook 840 G10"],      "Grace Lee",      "EMP007", "Operations",      "2024-02-01"),
        (hmap["HP EliteBook 840 G10"],      "Henry Wilson",   "EMP008", "Engineering",     "2024-03-15"),
        (hmap["Lenovo ThinkPad X1 Carbon"], "Iris Taylor",    "EMP009", "Product",         "2023-01-10"),
        (hmap["Lenovo ThinkPad X1 Carbon"], "Jack Anderson",  "EMP010", "Engineering",     "2023-03-20"),
        (hmap["Lenovo ThinkPad X1 Carbon"], "Karen Thomas",   "EMP011", "Support",         "2024-01-05"),
        (hmap["Dell OptiPlex 7090"],        "Liam Martinez",  "EMP012", "Support",         "2023-02-01"),
        (hmap["Dell OptiPlex 7090"],        "Mia Robinson",   "EMP013", "Support",         "2023-06-01"),
        (hmap["Cisco Catalyst 2960-X"],     "IT Admin",       "EMP099", "Infrastructure",  "2021-07-01"),
        (hmap["Cisco Catalyst 2960-X"],     "IT Admin",       "EMP099", "Infrastructure",  "2022-01-15"),
        (hmap["Cisco ISR 4331 Router"],     "IT Admin",       "EMP099", "Infrastructure",  "2021-09-01"),
        (hmap["Samsung 27\" Monitor"],      "Alice Johnson",  "EMP001", "Engineering",     "2023-04-01"),
        (hmap["Samsung 27\" Monitor"],      "Bob Smith",      "EMP002", "Engineering",     "2023-05-15"),
        (hmap["Samsung 27\" Monitor"],      "Carol White",    "EMP003", "Marketing",       "2023-07-10"),
        (hmap["Samsung 27\" Monitor"],      "David Brown",    "EMP004", "Finance",         "2024-01-20"),
        (hmap["Samsung 27\" Monitor"],      "Eve Davis",      "EMP005", "HR",              "2023-07-01"),
        (hmap["Samsung 27\" Monitor"],      "Frank Miller",   "EMP006", "Finance",         "2023-08-01"),
        (hmap["Samsung 27\" Monitor"],      "Grace Lee",      "EMP007", "Operations",      "2024-02-01"),
        (hmap["Samsung 27\" Monitor"],      "Henry Wilson",   "EMP008", "Engineering",     "2024-03-15"),
        (hmap["HP LaserJet Pro M404n"],     "Office Team",    "EMP050", "Administration",  "2022-08-01"),
        (hmap["Dell PowerEdge R740"],       "IT Admin",       "EMP099", "Infrastructure",  "2021-02-01"),
        (hmap["Lenovo ThinkPad Dock"],      "Alice Johnson",  "EMP001", "Engineering",     "2023-04-02"),
        (hmap["Lenovo ThinkPad Dock"],      "Bob Smith",      "EMP002", "Engineering",     "2023-05-16"),
        (hmap["Lenovo ThinkPad Dock"],      "Carol White",    "EMP003", "Marketing",       "2023-07-11"),
    ]
    for a in assignments:
        cur.execute("""
            INSERT INTO assignments (hardware_id,employee_name,employee_id,department,assigned_date)
            VALUES (%s,%s,%s,%s,%s)""", a)
    conn.commit()
    conn.close()

    print("✅ Seed complete!")
    print(f"   {len(vendors)} vendors | {len(hardware)} hardware items | {len(assignments)} assignments")

if __name__ == "__main__":
    seed()
