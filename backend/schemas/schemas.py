"""
Pydantic v2 schemas.

QA fixes:
  #7  HardwareUpdate now has model_validator for qty consistency
  #10 VendorResponse includes hardware_count
  #18 Removed unused EmailStr import
  #26 Removed misleading TODAY alias
  #30 VendorUpdate inherits all validators from VendorBase
"""
from pydantic import BaseModel, Field, field_validator, model_validator
from typing import Optional, List, Any
from datetime import date
import re

MIN_YEAR = 2010


def _parse_date(v: Any) -> Optional[date]:
    if v is None or v == "":
        return None
    if isinstance(v, date):
        return v
    if isinstance(v, str):
        try:
            return date.fromisoformat(v)
        except ValueError:
            raise ValueError("Date must be YYYY-MM-DD")
    raise ValueError("Invalid date value")


# ── Auth ──────────────────────────────────────────────────────────────────
class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=100)
    password: str = Field(..., min_length=1)

class TokenResponse(BaseModel):
    access_token: str
    token_type:   str = "bearer"
    username:     str
    full_name:    Optional[str]
    role:         str

class ChangePasswordRequest(BaseModel):
    old_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=100)

    @field_validator("new_password")
    @classmethod
    def password_strength(cls, v):
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"[0-9]", v):
            raise ValueError("Password must contain at least one digit")
        if not re.search(r"[^A-Za-z0-9]", v):
            raise ValueError("Password must contain at least one special character")
        return v


# ── Vendor ────────────────────────────────────────────────────────────────
class VendorBase(BaseModel):
    name:           str           = Field(..., min_length=2, max_length=200)
    contact_person: Optional[str] = Field(None, max_length=200)
    email:          Optional[str] = Field(None, max_length=200)
    phone:          Optional[str] = Field(None, max_length=50)
    address:        Optional[str] = Field(None, max_length=1000)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v):
        return v.strip()

    @field_validator("email")
    @classmethod
    def validate_email(cls, v):
        if not v or not v.strip():
            return None
        v = v.strip()
        if not re.match(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$", v):
            raise ValueError("Invalid email address format")
        return v.lower()

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v):
        if not v or not v.strip():
            return None
        digits = re.sub(r"[\s\-\(\)\+]", "", v)
        if not digits.isdigit() or not (7 <= len(digits) <= 15):
            raise ValueError("Phone must contain 7–15 digits")
        return v.strip()

    @field_validator("contact_person")
    @classmethod
    def strip_contact(cls, v):
        return v.strip() if v else v


class VendorCreate(VendorBase):
    pass

# QA #30: VendorUpdate inherits from VendorBase so all validators apply
class VendorUpdate(VendorBase):
    name:           Optional[str] = Field(None, min_length=2, max_length=200)
    contact_person: Optional[str] = Field(None, max_length=200)
    email:          Optional[str] = Field(None, max_length=200)
    phone:          Optional[str] = Field(None, max_length=50)
    address:        Optional[str] = Field(None, max_length=1000)

# QA #10: hardware_count included
class VendorResponse(VendorBase):
    id:             int
    hardware_count: int = 0
    created_at:     str
    updated_at:     str


# ── Hardware ──────────────────────────────────────────────────────────────
HARDWARE_CATEGORIES = [
    "Laptop","Desktop","Router","Switch","Monitor","Keyboard","Mouse",
    "Printer","Server","UPS","Projector","Tablet","Phone","Headset","Cable","Other"
]
HARDWARE_STATUSES = ["Active","Damaged","Repair","Retired"]


class HardwareBase(BaseModel):
    name:                str            = Field(..., min_length=2, max_length=300)
    category:            str
    vendor_id:           Optional[int]  = None
    serial_number:       Optional[str]  = Field(None, max_length=200)
    model:               Optional[str]  = Field(None, max_length=200)
    purchase_price:      Optional[float]= Field(None, ge=0, le=99_999_999)
    purchase_date:       Optional[str]  = None
    warranty_expiry:     Optional[str]  = None
    quantity_total:      int            = Field(1,  ge=1,  le=100_000)
    quantity_available:  int            = Field(1,  ge=0,  le=100_000)
    quantity_assigned:   int            = Field(0,  ge=0,  le=100_000)
    status:              str            = "Active"
    low_stock_threshold: int            = Field(2,  ge=1,  le=10_000)
    notes:               Optional[str]  = Field(None, max_length=2000)

    @field_validator("category")
    @classmethod
    def validate_category(cls, v):
        if v not in HARDWARE_CATEGORIES:
            raise ValueError(f"Invalid category. Must be one of: {', '.join(HARDWARE_CATEGORIES)}")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v):
        if v not in HARDWARE_STATUSES:
            raise ValueError(f"Invalid status. Must be one of: {', '.join(HARDWARE_STATUSES)}")
        return v

    @field_validator("purchase_date","warranty_expiry", mode="before")
    @classmethod
    def parse_date(cls, v):
        d = _parse_date(v)
        return str(d) if d else None

    @field_validator("purchase_date")
    @classmethod
    def validate_purchase_date(cls, v):
        if not v:
            return v
        d = date.fromisoformat(v)
        if d.year < MIN_YEAR:
            raise ValueError(f"Purchase date cannot be before {MIN_YEAR}")
        if d > date.today():
            raise ValueError("Purchase date cannot be in the future")
        return v

    @field_validator("warranty_expiry")
    @classmethod
    def validate_warranty(cls, v):
        if not v:
            return v
        d = date.fromisoformat(v)
        if d.year < MIN_YEAR:
            raise ValueError(f"Warranty date cannot be before {MIN_YEAR}")
        return v

    @field_validator("name","serial_number","model")
    @classmethod
    def strip_str(cls, v):
        return v.strip() if v else v

    @model_validator(mode="after")
    def cross_validate(self):
        # Qty consistency
        if self.quantity_available + self.quantity_assigned > self.quantity_total:
            raise ValueError(
                f"Available ({self.quantity_available}) + Assigned ({self.quantity_assigned}) "
                f"cannot exceed Total ({self.quantity_total})"
            )
        # Date ordering
        if self.warranty_expiry and self.purchase_date:
            if date.fromisoformat(self.warranty_expiry) <= date.fromisoformat(self.purchase_date):
                raise ValueError("Warranty expiry must be after purchase date")
        return self


class HardwareCreate(HardwareBase):
    pass


# QA #7: HardwareUpdate now has quantity model_validator
class HardwareUpdate(BaseModel):
    name:                Optional[str]   = Field(None, min_length=2, max_length=300)
    category:            Optional[str]   = None
    vendor_id:           Optional[int]   = None
    serial_number:       Optional[str]   = Field(None, max_length=200)
    model:               Optional[str]   = Field(None, max_length=200)
    purchase_price:      Optional[float] = Field(None, ge=0, le=99_999_999)
    purchase_date:       Optional[str]   = None
    warranty_expiry:     Optional[str]   = None
    quantity_total:      Optional[int]   = Field(None, ge=1, le=100_000)
    quantity_available:  Optional[int]   = Field(None, ge=0)
    quantity_assigned:   Optional[int]   = Field(None, ge=0)
    status:              Optional[str]   = None
    low_stock_threshold: Optional[int]   = Field(None, ge=1)
    notes:               Optional[str]   = Field(None, max_length=2000)

    @field_validator("category")
    @classmethod
    def validate_category(cls, v):
        if v and v not in HARDWARE_CATEGORIES:
            raise ValueError("Invalid category")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v):
        if v and v not in HARDWARE_STATUSES:
            raise ValueError("Invalid status")
        return v

    @field_validator("purchase_date","warranty_expiry", mode="before")
    @classmethod
    def parse_date(cls, v):
        d = _parse_date(v)
        return str(d) if d else None

    @field_validator("purchase_date")
    @classmethod
    def validate_purchase_date(cls, v):
        if not v:
            return v
        d = date.fromisoformat(v)
        if d.year < MIN_YEAR:
            raise ValueError(f"Purchase date cannot be before {MIN_YEAR}")
        if d > date.today():
            raise ValueError("Purchase date cannot be in the future")
        return v

    @model_validator(mode="after")
    def check_qty_consistency(self):
        """QA #7 – only validate if all three qty fields are provided."""
        t = self.quantity_total
        a = self.quantity_available
        s = self.quantity_assigned
        if t is not None and a is not None and s is not None:
            if a + s > t:
                raise ValueError(
                    f"Available ({a}) + Assigned ({s}) cannot exceed Total ({t})"
                )
        return self


class HardwareResponse(BaseModel):
    id:                  int
    name:                str
    category:            str
    vendor_id:           Optional[int]
    vendor_name:         Optional[str]
    serial_number:       Optional[str]
    model:               Optional[str]
    purchase_price:      Optional[float]
    purchase_date:       Optional[str]
    warranty_expiry:     Optional[str]
    quantity_total:      int
    quantity_available:  int
    quantity_assigned:   int
    status:              str
    low_stock_threshold: int
    notes:               Optional[str]
    created_at:          str
    updated_at:          str


# ── Assignment ────────────────────────────────────────────────────────────
class AssignmentCreate(BaseModel):
    hardware_id:   int
    employee_name: str           = Field(..., min_length=2, max_length=200)
    employee_id:   Optional[str] = Field(None, max_length=100)
    department:    Optional[str] = Field(None, max_length=200)
    assigned_date: str
    notes:         Optional[str] = Field(None, max_length=2000)

    @field_validator("employee_name","employee_id","department")
    @classmethod
    def strip_str(cls, v):
        return v.strip() if v else v

    @field_validator("assigned_date", mode="before")
    @classmethod
    def validate_date(cls, v):
        d = _parse_date(v)
        if d is None:
            raise ValueError("Assigned date is required")
        if d.year < MIN_YEAR:
            raise ValueError(f"Assigned date cannot be before {MIN_YEAR}")
        if d > date.today():
            raise ValueError("Assigned date cannot be in the future")
        return str(d)


class AssignmentUpdate(BaseModel):
    employee_name: Optional[str] = Field(None, min_length=2, max_length=200)
    employee_id:   Optional[str] = Field(None, max_length=100)
    department:    Optional[str] = Field(None, max_length=200)
    notes:         Optional[str] = Field(None, max_length=2000)


# QA #12: return accepts optional returned_date
class AssignmentReturn(BaseModel):
    returned_date: Optional[str] = None

    @field_validator("returned_date", mode="before")
    @classmethod
    def validate_date(cls, v):
        d = _parse_date(v)
        if d is None:
            return None
        if d > date.today():
            raise ValueError("Returned date cannot be in the future")
        return str(d)


class AssignmentResponse(BaseModel):
    id:                int
    hardware_id:       int
    hardware_name:     Optional[str]
    hardware_category: Optional[str] = None
    hardware_model:    Optional[str] = None
    employee_name:     str
    employee_id:       Optional[str]
    department:        Optional[str]
    assigned_date:     str
    returned_date:     Optional[str]
    is_active:         bool
    notes:             Optional[str]
    created_at:        str
    updated_at:        str


# ── Dashboard ─────────────────────────────────────────────────────────────
class DashboardStats(BaseModel):
    total_hardware_items: int
    total_quantity:       int
    available_quantity:   int
    assigned_quantity:    int
    total_vendors:        int
    active_assignments:   int
    total_asset_value:    float
    low_stock_items:      List[dict]
    by_category:          List[dict]
    by_status:            List[dict]
    recent_assignments:   List[dict]


# ── Audit ──────────────────────────────────────────────────────────────────
class AuditLogResponse(BaseModel):
    id:         int
    username:   str
    action:     str
    table_name: str
    record_id:  Optional[int]
    old_values: Optional[Any]
    new_values: Optional[Any]
    ip_address: Optional[str]
    user_agent: Optional[str]
    created_at: str


# ── Import ─────────────────────────────────────────────────────────────────
class ImportResultRow(BaseModel):
    row:    int
    name:   str
    status: str      # "imported" | "updated" | "skipped" | "error"
    reason: Optional[str] = None

class ImportResult(BaseModel):
    total:    int
    imported: int
    updated:  int
    skipped:  int
    errors:   int
    rows:     List[ImportResultRow]
