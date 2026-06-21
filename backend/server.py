from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import io
import uuid
import logging
import random
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

import bcrypt
import jwt
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Query
from fastapi.responses import PlainTextResponse, StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from openpyxl import Workbook
from pydantic import BaseModel, Field

# ------------------------------------------------------------------
# Setup
# ------------------------------------------------------------------
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = "HS256"

app = FastAPI(title="Billing & Inventory API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("billing")

# ------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def new_id() -> str:
    return str(uuid.uuid4())

def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()

def verify_password(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False

def create_token(user_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

async def get_current_user(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(401, "Missing token")
    try:
        payload = jwt.decode(auth[7:], JWT_SECRET, algorithms=[JWT_ALG])
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(401, "User not found")
        return user
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid token")

def require_role(*roles: str):
    async def checker(user: dict = Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(403, "Forbidden")
        return user
    return checker

# ------------------------------------------------------------------
# Models
# ------------------------------------------------------------------
Role = Literal["admin", "store_manager", "sales_person"]

class LoginIn(BaseModel):
    username: str
    password: str

class UserOut(BaseModel):
    id: str
    username: str
    name: str
    role: Role

class UserCreate(BaseModel):
    username: str
    name: str
    role: Role
    password: str

class Category(BaseModel):
    id: str = Field(default_factory=new_id)
    name: str
    created_at: str = Field(default_factory=now_iso)

class CategoryIn(BaseModel):
    name: str

class Product(BaseModel):
    id: str = Field(default_factory=new_id)
    name: str
    sku: str
    barcode: str = ""
    hsn_code: str = ""
    category_id: Optional[str] = None
    brand: str = ""
    unit: str = "pcs"
    purchase_price: float = 0
    selling_price: float = 0
    gst_percent: float = 0
    stock: float = 0
    min_stock: float = 5
    image_url: str = ""
    status: bool = True
    created_at: str = Field(default_factory=now_iso)

class ProductIn(BaseModel):
    name: str
    sku: Optional[str] = None
    barcode: str = ""
    hsn_code: str = ""
    category_id: Optional[str] = None
    brand: str = ""
    unit: str = "pcs"
    purchase_price: float = 0
    selling_price: float = 0
    gst_percent: float = 0
    stock: float = 0
    min_stock: float = 5
    image_url: str = ""
    status: bool = True

class Party(BaseModel):
    id: str = Field(default_factory=new_id)
    name: str
    phone: str = ""
    email: str = ""
    address: str = ""
    gst_number: str = ""
    type: Literal["customer", "supplier"]
    balance: float = 0
    created_at: str = Field(default_factory=now_iso)

class PartyIn(BaseModel):
    name: str
    phone: str = ""
    email: str = ""
    address: str = ""
    gst_number: str = ""

class TxItem(BaseModel):
    product_id: str
    name: str
    qty: float
    price: float
    gst_percent: float = 0
    discount: float = 0

class TransactionIn(BaseModel):
    party_id: Optional[str] = None
    party_name: str = ""
    items: List[TxItem]
    discount: float = 0
    discount_type: Literal["amount", "percent"] = "amount"
    customer_type: Literal["retail", "wholesale"] = "retail"
    payment_mode: str = "cash"  # cash | card | upi | credit
    note: str = ""

class Transaction(BaseModel):
    id: str = Field(default_factory=new_id)
    number: str
    type: Literal["sale", "purchase"]
    party_id: Optional[str] = None
    party_name: str = ""
    items: List[TxItem]
    subtotal: float
    gst_total: float
    discount: float
    discount_type: Literal["amount", "percent"] = "amount"
    customer_type: Literal["retail", "wholesale"] = "retail"
    total: float
    payment_mode: str
    note: str = ""
    created_by: str = ""
    created_at: str = Field(default_factory=now_iso)

class CashEntryIn(BaseModel):
    type: Literal["income", "expense"]
    amount: float
    category: str
    note: str = ""

class CashEntry(BaseModel):
    id: str = Field(default_factory=new_id)
    type: Literal["income", "expense"]
    amount: float
    category: str
    note: str = ""
    created_at: str = Field(default_factory=now_iso)

class StockAdjustIn(BaseModel):
    product_id: str
    qty_change: float
    reason: str = ""

class Settings(BaseModel):
    # Company
    company_name: str = "My Business"
    brand_name: str = ""
    logo_url: str = ""
    brand_logo_url: str = ""
    favicon_url: str = ""
    address: str = ""
    gst_number: str = ""
    pan_number: str = ""
    phone: str = ""
    email: str = ""
    website: str = ""
    # Banking
    bank_name: str = ""
    bank_account_holder: str = ""
    bank_account_number: str = ""
    ifsc_code: str = ""
    bank_branch: str = ""
    # UPI
    upi_id: str = ""
    qr_code_url: str = ""
    # Invoice
    invoice_prefix: str = "INV"
    purchase_prefix: str = "PUR"
    invoice_footer: str = "Thank you for your business!"
    invoice_template: Literal["tally", "simple", "modern", "marg"] = "tally"
    signature_url: str = ""
    # Tax
    default_gst: float = 18
    currency: str = "INR"
    currency_symbol: str = "₹"
    financial_year: str = "2025-26"
    # Online store
    online_store_enabled: bool = True
    online_store_slug: str = "shop"
    online_store_tagline: str = ""
    whatsapp_number: str = ""
    # Social
    social_facebook: str = ""
    social_instagram: str = ""
    social_twitter: str = ""

class TicketIn(BaseModel):
    subject: str
    priority: Literal["low", "medium", "high", "urgent"] = "medium"
    description: str
    attachment_url: str = ""
    category: str = "general"  # general | bug | feature

class Ticket(BaseModel):
    id: str = Field(default_factory=new_id)
    subject: str
    priority: Literal["low", "medium", "high", "urgent"] = "medium"
    description: str
    attachment_url: str = ""
    category: str = "general"
    status: Literal["open", "in_progress", "resolved", "closed"] = "open"
    created_by_id: str
    created_by_name: str
    created_at: str = Field(default_factory=now_iso)
    updated_at: str = Field(default_factory=now_iso)

class CampaignIn(BaseModel):
    title: str
    channel: Literal["whatsapp", "sms", "facebook", "email"] = "whatsapp"
    message: str
    audience: Literal["all", "retail", "wholesale", "birthday", "selected"] = "all"
    customer_ids: List[str] = []

class Campaign(BaseModel):
    id: str = Field(default_factory=new_id)
    title: str
    channel: str
    message: str
    audience: str
    customer_ids: List[str] = []
    sent_count: int = 0
    created_by_name: str = ""
    created_at: str = Field(default_factory=now_iso)

class HeldBillIn(BaseModel):
    party_id: Optional[str] = None
    party_name: str = ""
    items: List[TxItem]
    discount: float = 0
    discount_type: str = "amount"
    customer_type: str = "retail"
    payment_mode: str = "cash"
    note: str = ""

class NoteIn(BaseModel):
    title: str
    body: str = ""
    priority: Literal["low", "medium", "high"] = "medium"
    status: Literal["pending", "completed"] = "pending"
    pinned: bool = False

class Note(BaseModel):
    id: str = Field(default_factory=new_id)
    title: str
    body: str = ""
    priority: Literal["low", "medium", "high"] = "medium"
    status: Literal["pending", "completed"] = "pending"
    pinned: bool = False
    created_by_id: str
    created_by_name: str
    created_at: str = Field(default_factory=now_iso)
    updated_at: str = Field(default_factory=now_iso)

# ------------------------------------------------------------------
# Auth
# ------------------------------------------------------------------
@api.post("/auth/login")
async def login(data: LoginIn):
    u = await db.users.find_one({"username": data.username.lower()})
    if not u or not verify_password(data.password, u["password_hash"]):
        raise HTTPException(401, "Invalid username or password")
    token = create_token(u["id"], u["role"])
    return {
        "token": token,
        "user": {"id": u["id"], "username": u["username"], "name": u["name"], "role": u["role"]},
    }

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user

# ------------------------------------------------------------------
# Users (admin only)
# ------------------------------------------------------------------
@api.get("/users")
async def list_users(_=Depends(require_role("admin"))):
    return await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)

@api.post("/users")
async def create_user(data: UserCreate, _=Depends(require_role("admin"))):
    if await db.users.find_one({"username": data.username.lower()}):
        raise HTTPException(400, "Username already exists")
    u = {
        "id": new_id(),
        "username": data.username.lower(),
        "name": data.name,
        "role": data.role,
        "password_hash": hash_password(data.password),
        "created_at": now_iso(),
    }
    await db.users.insert_one(u)
    u.pop("password_hash")
    u.pop("_id", None)
    return u

@api.delete("/users/{uid}")
async def delete_user(uid: str, current=Depends(require_role("admin"))):
    if current["id"] == uid:
        raise HTTPException(400, "Cannot delete yourself")
    await db.users.delete_one({"id": uid})
    return {"ok": True}

# ------------------------------------------------------------------
# Categories
# ------------------------------------------------------------------
@api.get("/categories")
async def list_categories(_=Depends(get_current_user)):
    return await db.categories.find({}, {"_id": 0}).to_list(1000)

@api.post("/categories")
async def create_category(data: CategoryIn, _=Depends(require_role("admin", "store_manager"))):
    c = Category(name=data.name).model_dump()
    await db.categories.insert_one(c)
    c.pop("_id", None)
    return c

@api.put("/categories/{cid}")
async def update_category(cid: str, data: CategoryIn, _=Depends(require_role("admin", "store_manager"))):
    await db.categories.update_one({"id": cid}, {"$set": {"name": data.name}})
    return {"ok": True}

@api.delete("/categories/{cid}")
async def delete_category(cid: str, _=Depends(require_role("admin"))):
    await db.categories.delete_one({"id": cid})
    return {"ok": True}

# ------------------------------------------------------------------
# Products
# ------------------------------------------------------------------
def gen_sku() -> str:
    return "SKU-" + str(random.randint(10000, 99999))

@api.get("/products")
async def list_products(_=Depends(get_current_user)):
    return await db.products.find({}, {"_id": 0}).to_list(2000)

@api.post("/products")
async def create_product(data: ProductIn, _=Depends(require_role("admin", "store_manager"))):
    d = data.model_dump()
    if not d.get("sku"):
        d["sku"] = gen_sku()
    p = Product(**d).model_dump()
    await db.products.insert_one(p)
    p.pop("_id", None)
    return p

@api.put("/products/{pid}")
async def update_product(pid: str, data: ProductIn, _=Depends(require_role("admin", "store_manager"))):
    d = data.model_dump()
    if not d.get("sku"):
        d.pop("sku", None)
    await db.products.update_one({"id": pid}, {"$set": d})
    p = await db.products.find_one({"id": pid}, {"_id": 0})
    return p

@api.delete("/products/{pid}")
async def delete_product(pid: str, _=Depends(require_role("admin"))):
    await db.products.delete_one({"id": pid})
    return {"ok": True}

@api.post("/products/{pid}/adjust")
async def adjust_stock(pid: str, data: StockAdjustIn, user=Depends(require_role("admin", "store_manager"))):
    p = await db.products.find_one({"id": pid})
    if not p:
        raise HTTPException(404, "Product not found")
    new_stock = p["stock"] + data.qty_change
    await db.products.update_one({"id": pid}, {"$set": {"stock": new_stock}})
    await db.stock_history.insert_one({
        "id": new_id(), "product_id": pid, "product_name": p["name"],
        "qty_change": data.qty_change, "reason": data.reason or "adjustment",
        "user": user["name"], "created_at": now_iso(),
    })
    return {"ok": True, "new_stock": new_stock}

@api.get("/stock-history")
async def stock_history(_=Depends(get_current_user)):
    return await db.stock_history.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)

# ------------------------------------------------------------------
# Parties (Customers / Suppliers)
# ------------------------------------------------------------------
@api.get("/customers")
async def list_customers(_=Depends(get_current_user)):
    return await db.parties.find({"type": "customer"}, {"_id": 0}).to_list(1000)

@api.post("/customers")
async def create_customer(data: PartyIn, _=Depends(get_current_user)):
    p = Party(**data.model_dump(), type="customer").model_dump()
    await db.parties.insert_one(p)
    p.pop("_id", None)
    return p

@api.put("/customers/{pid}")
async def update_customer(pid: str, data: PartyIn, _=Depends(get_current_user)):
    await db.parties.update_one({"id": pid, "type": "customer"}, {"$set": data.model_dump()})
    return {"ok": True}

@api.delete("/customers/{pid}")
async def delete_customer(pid: str, _=Depends(require_role("admin"))):
    await db.parties.delete_one({"id": pid, "type": "customer"})
    return {"ok": True}

@api.get("/suppliers")
async def list_suppliers(_=Depends(get_current_user)):
    return await db.parties.find({"type": "supplier"}, {"_id": 0}).to_list(1000)

@api.post("/suppliers")
async def create_supplier(data: PartyIn, _=Depends(require_role("admin", "store_manager"))):
    p = Party(**data.model_dump(), type="supplier").model_dump()
    await db.parties.insert_one(p)
    p.pop("_id", None)
    return p

@api.put("/suppliers/{pid}")
async def update_supplier(pid: str, data: PartyIn, _=Depends(require_role("admin", "store_manager"))):
    await db.parties.update_one({"id": pid, "type": "supplier"}, {"$set": data.model_dump()})
    return {"ok": True}

@api.delete("/suppliers/{pid}")
async def delete_supplier(pid: str, _=Depends(require_role("admin"))):
    await db.parties.delete_one({"id": pid, "type": "supplier"})
    return {"ok": True}

# ------------------------------------------------------------------
# Transactions (Purchases / Sales)
# ------------------------------------------------------------------
def calc_totals(items: List[TxItem], discount: float, discount_type: str = "amount"):
    subtotal = 0.0
    gst_total = 0.0
    for it in items:
        line = it.qty * it.price - it.discount
        subtotal += line
        gst_total += line * (it.gst_percent / 100)
    pre_disc = subtotal + gst_total
    if discount_type == "percent":
        disc_amount = pre_disc * (discount / 100)
    else:
        disc_amount = discount
    total = pre_disc - disc_amount
    return round(subtotal, 2), round(gst_total, 2), round(total, 2), round(disc_amount, 2)

async def _create_transaction(kind: str, data: TransactionIn, user: dict, prefix: str):
    items = data.items
    subtotal, gst_total, total, disc_amount = calc_totals(items, data.discount, data.discount_type)
    count = await db.transactions.count_documents({"type": kind})
    # Allow settings to override prefix
    s = await db.settings.find_one({"id": "default"}, {"_id": 0})
    if s:
        prefix = (s.get("invoice_prefix") if kind == "sale" else s.get("purchase_prefix")) or prefix
    number = f"{prefix}-{(count + 1):05d}"
    tx = Transaction(
        number=number, type=kind, party_id=data.party_id, party_name=data.party_name,
        items=items, subtotal=subtotal, gst_total=gst_total,
        discount=disc_amount, discount_type=data.discount_type,
        customer_type=data.customer_type, total=total,
        payment_mode=data.payment_mode, note=data.note, created_by=user["name"],
    ).model_dump()
    await db.transactions.insert_one(tx)
    # update stock
    sign = 1 if kind == "purchase" else -1
    for it in items:
        await db.products.update_one(
            {"id": it.product_id},
            {"$inc": {"stock": sign * it.qty}},
        )
        await db.stock_history.insert_one({
            "id": new_id(), "product_id": it.product_id, "product_name": it.name,
            "qty_change": sign * it.qty, "reason": f"{kind} {number}",
            "user": user["name"], "created_at": now_iso(),
        })
    # cash book
    if data.payment_mode != "credit":
        await db.cash_entries.insert_one({
            "id": new_id(),
            "type": "income" if kind == "sale" else "expense",
            "amount": total,
            "category": "Sales" if kind == "sale" else "Purchase",
            "note": f"{kind} {number}",
            "created_at": now_iso(),
        })
    tx.pop("_id", None)
    return tx

@api.get("/sales")
async def list_sales(_=Depends(get_current_user)):
    return await db.transactions.find({"type": "sale"}, {"_id": 0}).sort("created_at", -1).to_list(1000)

@api.post("/sales")
async def create_sale(data: TransactionIn, user=Depends(require_role("admin", "sales_person"))):
    return await _create_transaction("sale", data, user, "INV")

@api.get("/sales/{tid}")
async def get_sale(tid: str, _=Depends(get_current_user)):
    t = await db.transactions.find_one({"id": tid}, {"_id": 0})
    if not t:
        raise HTTPException(404, "Not found")
    return t

@api.delete("/sales/{tid}")
async def delete_sale(tid: str, _=Depends(require_role("admin"))):
    t = await db.transactions.find_one({"id": tid})
    if not t:
        raise HTTPException(404, "Not found")
    # revert stock
    for it in t["items"]:
        await db.products.update_one({"id": it["product_id"]}, {"$inc": {"stock": it["qty"]}})
    await db.transactions.delete_one({"id": tid})
    return {"ok": True}

@api.get("/purchases")
async def list_purchases(_=Depends(get_current_user)):
    return await db.transactions.find({"type": "purchase"}, {"_id": 0}).sort("created_at", -1).to_list(1000)

@api.post("/purchases")
async def create_purchase(data: TransactionIn, user=Depends(require_role("admin", "store_manager"))):
    return await _create_transaction("purchase", data, user, "PUR")

# ------------------------------------------------------------------
# Cash book / Accounting
# ------------------------------------------------------------------
@api.get("/cash-entries")
async def list_cash(_=Depends(require_role("admin"))):
    return await db.cash_entries.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)

@api.post("/cash-entries")
async def add_cash(data: CashEntryIn, _=Depends(require_role("admin"))):
    c = CashEntry(**data.model_dump()).model_dump()
    await db.cash_entries.insert_one(c)
    c.pop("_id", None)
    return c

# ------------------------------------------------------------------
# Dashboard & Analytics
# ------------------------------------------------------------------
def parse_iso(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))

@api.get("/dashboard")
async def dashboard(
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    _=Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    today_start = datetime(now.year, now.month, now.day, tzinfo=timezone.utc)
    month_start = datetime(now.year, now.month, 1, tzinfo=timezone.utc)

    # parse range (defaults: last 30 days)
    def _parse_date(s: str, end: bool = False) -> Optional[datetime]:
        try:
            d = datetime.fromisoformat(s)
            if d.tzinfo is None:
                d = d.replace(tzinfo=timezone.utc)
            if end:
                d = d.replace(hour=23, minute=59, second=59, microsecond=999000)
            return d
        except Exception:
            return None

    range_from = _parse_date(from_date) if from_date else (today_start - timedelta(days=29))
    range_to = _parse_date(to_date, end=True) if to_date else (today_start + timedelta(days=1) - timedelta(microseconds=1))
    if range_from is None:
        range_from = today_start - timedelta(days=29)
    if range_to is None:
        range_to = today_start + timedelta(days=1) - timedelta(microseconds=1)

    sales = await db.transactions.find({"type": "sale"}, {"_id": 0}).to_list(10000)
    purchases = await db.transactions.find({"type": "purchase"}, {"_id": 0}).to_list(10000)
    products = await db.products.find({}, {"_id": 0}).to_list(10000)
    cash = await db.cash_entries.find({}, {"_id": 0}).to_list(10000)

    def in_range(iso: str) -> bool:
        d = parse_iso(iso)
        return range_from <= d <= range_to

    sales_r = [s for s in sales if in_range(s["created_at"])]
    purchases_r = [p for p in purchases if in_range(p["created_at"])]
    cash_r = [c for c in cash if in_range(c["created_at"])]

    range_sales_total = sum(s["total"] for s in sales_r)
    range_purchase_total = sum(p["total"] for p in purchases_r)
    today_sales = sum(s["total"] for s in sales if parse_iso(s["created_at"]) >= today_start)
    today_purchase = sum(p["total"] for p in purchases if parse_iso(p["created_at"]) >= today_start)
    monthly_revenue = sum(s["total"] for s in sales if parse_iso(s["created_at"]) >= month_start)

    pmap = {p["id"]: p for p in products}

    # range P&L
    range_cogs = 0.0
    range_revenue = 0.0
    today_profit = 0.0
    for s in sales_r:
        for it in s["items"]:
            pp = pmap.get(it["product_id"], {}).get("purchase_price", 0)
            range_cogs += pp * it["qty"]
            range_revenue += (it["price"] * it["qty"]) - it["discount"]
    for s in sales:
        if parse_iso(s["created_at"]) >= today_start:
            for it in s["items"]:
                pp = pmap.get(it["product_id"], {}).get("purchase_price", 0)
                today_profit += (it["price"] - pp) * it["qty"] - it["discount"]
    range_expenses = sum(c["amount"] for c in cash_r if c["type"] == "expense")
    range_income = sum(c["amount"] for c in cash_r if c["type"] == "income")
    range_net = (range_revenue - range_cogs) + (range_income - range_expenses) - sum(s.get("discount", 0) for s in sales_r)
    profit = max(range_net, 0)
    loss = abs(min(range_net, 0))

    cash_balance = sum(c["amount"] for c in cash if c["type"] == "income") - sum(c["amount"] for c in cash if c["type"] == "expense")
    inventory_value = sum(p["stock"] * p["purchase_price"] for p in products)
    low_stock = [p for p in products if 0 < p["stock"] <= p["min_stock"]]
    out_of_stock = [p for p in products if p["stock"] <= 0]

    # Trend within the range (clamp to 60 days bucket)
    span_days = max(1, (range_to.date() - range_from.date()).days + 1)
    span_days = min(span_days, 60)
    trend = []
    end_day = datetime(range_to.year, range_to.month, range_to.day, tzinfo=timezone.utc)
    for i in range(span_days - 1, -1, -1):
        d = end_day - timedelta(days=i)
        d_end = d + timedelta(days=1)
        day_sales = sum(s["total"] for s in sales if d <= parse_iso(s["created_at"]) < d_end)
        day_purch = sum(p["total"] for p in purchases if d <= parse_iso(p["created_at"]) < d_end)
        trend.append({"date": d.strftime("%d %b"), "sales": round(day_sales, 2), "purchase": round(day_purch, 2)})

    # Fast/Top/Slow movers within range
    qty_map = {}
    for s in sales_r:
        for it in s["items"]:
            qty_map[it["product_id"]] = qty_map.get(it["product_id"], 0) + it["qty"]
    top = sorted(qty_map.items(), key=lambda x: -x[1])[:5]
    top_products = [{"name": pmap.get(pid, {}).get("name", "Unknown"), "qty": q} for pid, q in top]
    fast_moving = [{"name": pmap.get(pid, {}).get("name", "Unknown"), "per_day": round(q / span_days, 2), "qty": q}
                   for pid, q in sorted(qty_map.items(), key=lambda x: -x[1])[:5]]
    slow_moving = [{"name": pmap.get(pid, {}).get("name", "Unknown"), "qty": q}
                   for pid, q in sorted(qty_map.items(), key=lambda x: x[1])[:5]]

    sold_ids = set(qty_map.keys())
    dead = [{"name": p["name"], "stock": p["stock"]} for p in products if p["id"] not in sold_ids][:5]

    return {
        "range": {"from": range_from.date().isoformat(), "to": range_to.date().isoformat(), "days": span_days},
        "range_sales": round(range_sales_total, 2),
        "range_purchase": round(range_purchase_total, 2),
        "range_profit": round(profit, 2),
        "range_loss": round(loss, 2),
        "today_sales": round(today_sales, 2),
        "today_purchase": round(today_purchase, 2),
        "today_profit": round(today_profit, 2),
        "monthly_revenue": round(monthly_revenue, 2),
        "cash_balance": round(cash_balance, 2),
        "inventory_value": round(inventory_value, 2),
        "total_products": len(products),
        "total_customers": await db.parties.count_documents({"type": "customer"}),
        "total_suppliers": await db.parties.count_documents({"type": "supplier"}),
        "low_stock_count": len(low_stock),
        "out_of_stock_count": len(out_of_stock),
        "low_stock_items": low_stock[:5],
        "trend": trend,
        "top_products": top_products,
        "fast_moving": fast_moving,
        "slow_moving": slow_moving,
        "dead_stock": dead,
        "recent_sales": sorted(sales_r, key=lambda x: x["created_at"], reverse=True)[:5],
        "recent_purchases": sorted(purchases_r, key=lambda x: x["created_at"], reverse=True)[:5],
    }

# ------------------------------------------------------------------
# Reports (CSV / Excel exports with filters)
# ------------------------------------------------------------------
def to_csv(rows: List[dict], cols: List[str]) -> str:
    out = [",".join(cols)]
    for r in rows:
        out.append(",".join(str(r.get(c, "")).replace(",", " ") for c in cols))
    return "\n".join(out)

def to_xlsx(rows: List[dict], cols: List[str], sheet_name: str = "Report") -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = sheet_name[:30]
    ws.append([c.replace("_", " ").title() for c in cols])
    for r in rows:
        ws.append([r.get(c, "") for c in cols])
    for i, col in enumerate(cols, start=1):
        max_len = max((len(str(r.get(col, ""))) for r in rows), default=0)
        ws.column_dimensions[ws.cell(row=1, column=i).column_letter].width = max(12, min(max_len + 2, 30))
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.read()

def _in_date_range(iso: str, fr: Optional[str], to: Optional[str]) -> bool:
    d = parse_iso(iso)
    if fr:
        fr_d = datetime.fromisoformat(fr)
        if fr_d.tzinfo is None:
            fr_d = fr_d.replace(tzinfo=timezone.utc)
        if d < fr_d:
            return False
    if to:
        to_d = datetime.fromisoformat(to).replace(hour=23, minute=59, second=59)
        if to_d.tzinfo is None:
            to_d = to_d.replace(tzinfo=timezone.utc)
        if d > to_d:
            return False
    return True

def _stream(data: bytes, fmt: str, name: str):
    if fmt == "xlsx":
        return StreamingResponse(
            io.BytesIO(data),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="{name}.xlsx"'},
        )
    # csv (default)
    return PlainTextResponse(data.decode() if isinstance(data, bytes) else data, headers={"Content-Disposition": f'attachment; filename="{name}.csv"'})

async def _filtered_sales(
    fr: Optional[str], to: Optional[str], customer_id: Optional[str],
    payment_mode: Optional[str], user_name: Optional[str], product_id: Optional[str],
    category_id: Optional[str],
):
    sales = await db.transactions.find({"type": "sale"}, {"_id": 0}).to_list(10000)
    products = await db.products.find({}, {"_id": 0}).to_list(10000)
    pmap = {p["id"]: p for p in products}

    def keep(s):
        if not _in_date_range(s["created_at"], fr, to):
            return False
        if customer_id and s.get("party_id") != customer_id:
            return False
        if payment_mode and s.get("payment_mode") != payment_mode:
            return False
        if user_name and s.get("created_by") != user_name:
            return False
        if product_id and not any(it["product_id"] == product_id for it in s["items"]):
            return False
        if category_id and not any(pmap.get(it["product_id"], {}).get("category_id") == category_id for it in s["items"]):
            return False
        return True
    return [s for s in sales if keep(s)]

async def _filtered_purchases(
    fr: Optional[str], to: Optional[str], supplier_id: Optional[str],
    payment_mode: Optional[str], product_id: Optional[str], category_id: Optional[str],
):
    purchases = await db.transactions.find({"type": "purchase"}, {"_id": 0}).to_list(10000)
    products = await db.products.find({}, {"_id": 0}).to_list(10000)
    pmap = {p["id"]: p for p in products}

    def keep(p):
        if not _in_date_range(p["created_at"], fr, to):
            return False
        if supplier_id and p.get("party_id") != supplier_id:
            return False
        if payment_mode and p.get("payment_mode") != payment_mode:
            return False
        if product_id and not any(it["product_id"] == product_id for it in p["items"]):
            return False
        if category_id and not any(pmap.get(it["product_id"], {}).get("category_id") == category_id for it in p["items"]):
            return False
        return True
    return [p for p in purchases if keep(p)]

@api.get("/reports/sales")
async def report_sales(
    fr: Optional[str] = Query(None, alias="from"),
    to: Optional[str] = Query(None, alias="to"),
    customer_id: Optional[str] = None,
    payment_mode: Optional[str] = None,
    user_name: Optional[str] = Query(None, alias="user"),
    product_id: Optional[str] = None,
    category_id: Optional[str] = None,
    fmt: str = "csv",
    _=Depends(require_role("admin", "store_manager")),
):
    sales = await _filtered_sales(fr, to, customer_id, payment_mode, user_name, product_id, category_id)
    rows = [{
        "number": s["number"], "date": s["created_at"][:10], "customer": s["party_name"],
        "customer_type": s.get("customer_type", "retail"),
        "subtotal": s["subtotal"], "gst": s["gst_total"], "discount": s["discount"],
        "total": s["total"], "payment": s["payment_mode"], "user": s.get("created_by", ""),
    } for s in sales]
    cols = ["number", "date", "customer", "customer_type", "subtotal", "gst", "discount", "total", "payment", "user"]
    if fmt == "json":
        return {"rows": rows, "cols": cols, "totals": {"total": sum(r["total"] for r in rows), "count": len(rows)}}
    if fmt == "xlsx":
        return _stream(to_xlsx(rows, cols, "Sales"), "xlsx", "sales-report")
    return _stream(to_csv(rows, cols).encode(), "csv", "sales-report")

@api.get("/reports/purchases")
async def report_purchases(
    fr: Optional[str] = Query(None, alias="from"),
    to: Optional[str] = Query(None, alias="to"),
    supplier_id: Optional[str] = None,
    payment_mode: Optional[str] = None,
    product_id: Optional[str] = None,
    category_id: Optional[str] = None,
    fmt: str = "csv",
    _=Depends(require_role("admin", "store_manager")),
):
    purchases = await _filtered_purchases(fr, to, supplier_id, payment_mode, product_id, category_id)
    rows = [{
        "number": s["number"], "date": s["created_at"][:10], "supplier": s["party_name"],
        "subtotal": s["subtotal"], "gst": s["gst_total"], "total": s["total"],
        "payment": s["payment_mode"],
    } for s in purchases]
    cols = ["number", "date", "supplier", "subtotal", "gst", "total", "payment"]
    if fmt == "json":
        return {"rows": rows, "cols": cols, "totals": {"total": sum(r["total"] for r in rows), "count": len(rows)}}
    if fmt == "xlsx":
        return _stream(to_xlsx(rows, cols, "Purchases"), "xlsx", "purchases-report")
    return _stream(to_csv(rows, cols).encode(), "csv", "purchases-report")

@api.get("/reports/inventory")
async def report_inventory(
    category_id: Optional[str] = None,
    stock_status: Optional[str] = None,  # ok | low | out
    fmt: str = "csv",
    _=Depends(require_role("admin", "store_manager")),
):
    items = await db.products.find({}, {"_id": 0}).to_list(10000)
    def keep(p):
        if category_id and p.get("category_id") != category_id:
            return False
        if stock_status == "low" and not (0 < p["stock"] <= p["min_stock"]):
            return False
        if stock_status == "out" and p["stock"] > 0:
            return False
        if stock_status == "ok" and p["stock"] <= p["min_stock"]:
            return False
        return True
    items = [p for p in items if keep(p)]
    rows = [{
        "sku": p["sku"], "name": p["name"], "brand": p.get("brand", ""),
        "stock": p["stock"], "min_stock": p["min_stock"],
        "purchase_price": p["purchase_price"], "selling_price": p["selling_price"],
        "value": round(p["stock"] * p["purchase_price"], 2),
    } for p in items]
    cols = ["sku", "name", "brand", "stock", "min_stock", "purchase_price", "selling_price", "value"]
    if fmt == "json":
        return {"rows": rows, "cols": cols, "totals": {"value": sum(r["value"] for r in rows), "count": len(rows)}}
    if fmt == "xlsx":
        return _stream(to_xlsx(rows, cols, "Inventory"), "xlsx", "inventory-report")
    return _stream(to_csv(rows, cols).encode(), "csv", "inventory-report")

@api.get("/reports/profit-loss")
async def profit_loss(
    fr: Optional[str] = Query(None, alias="from"),
    to: Optional[str] = Query(None, alias="to"),
    _=Depends(require_role("admin")),
):
    sales = await _filtered_sales(fr, to, None, None, None, None, None)
    products = await db.products.find({}, {"_id": 0}).to_list(10000)
    pmap = {p["id"]: p for p in products}
    revenue = sum(s["total"] for s in sales)
    cogs = 0
    for s in sales:
        for it in s["items"]:
            cogs += pmap.get(it["product_id"], {}).get("purchase_price", 0) * it["qty"]
    cash = await db.cash_entries.find({}, {"_id": 0}).to_list(10000)
    cash_r = [c for c in cash if _in_date_range(c["created_at"], fr, to)]
    expenses = sum(c["amount"] for c in cash_r if c["type"] == "expense")
    return {"revenue": round(revenue, 2), "cogs": round(cogs, 2),
            "gross_profit": round(revenue - cogs, 2), "expenses": round(expenses, 2),
            "net_profit": round(revenue - cogs - expenses, 2)}

# ------------------------------------------------------------------
# CA / GST Reports
# ------------------------------------------------------------------

def _split_gst(line_taxable: float, gst_percent: float, intra_state: bool = True):
    gst = line_taxable * (gst_percent / 100)
    if intra_state:
        return round(gst / 2, 2), round(gst / 2, 2), 0.0
    return 0.0, 0.0, round(gst, 2)

async def _gst_sales_rows(fr, to, party_type=None, party_kind="any"):
    """Build per-invoice rows with GST breakup. party_kind: 'b2b'|'b2c'|'any'."""
    sales = await _filtered_sales(fr, to, None, None, None, None, None)
    parties = await db.parties.find({}, {"_id": 0}).to_list(10000)
    pmap = {p["id"]: p for p in parties}
    rows = []
    for s in sales:
        cust = pmap.get(s.get("party_id"), {}) if s.get("party_id") else {}
        gstin = cust.get("gst_number", "")
        if party_kind == "b2b" and not gstin:
            continue
        if party_kind == "b2c" and gstin:
            continue
        taxable = s["subtotal"]
        # naive intra-state assumption
        cgst, sgst, igst = _split_gst(taxable, (s["gst_total"] / taxable * 100) if taxable else 0, intra_state=True)
        rows.append({
            "invoice_number": s["number"],
            "invoice_date": s["created_at"][:10],
            "customer": s["party_name"],
            "customer_gstin": gstin,
            "customer_type": s.get("customer_type", "retail"),
            "taxable_value": round(taxable, 2),
            "cgst": cgst, "sgst": sgst, "igst": igst,
            "total_gst": round(s["gst_total"], 2),
            "discount": round(s.get("discount", 0), 2),
            "invoice_total": round(s["total"], 2),
            "payment": s["payment_mode"],
            "payment_status": "Paid" if s["payment_mode"] != "credit" else "Pending",
        })
    return rows

GST_COLS = ["invoice_number","invoice_date","customer","customer_gstin","customer_type",
            "taxable_value","cgst","sgst","igst","total_gst","discount","invoice_total","payment","payment_status"]

def _gst_send(rows, cols, name, fmt):
    if fmt == "json":
        return {"rows": rows, "cols": cols, "totals": {
            "count": len(rows),
            "taxable": round(sum(r.get("taxable_value", 0) for r in rows), 2),
            "gst": round(sum(r.get("total_gst", 0) for r in rows), 2),
            "total": round(sum(r.get("invoice_total", r.get("total", 0)) for r in rows), 2),
        }}
    if fmt == "xlsx":
        return _stream(to_xlsx(rows, cols, name[:30]), "xlsx", name)
    return _stream(to_csv(rows, cols).encode(), "csv", name)

@api.get("/reports/gstr1")
async def report_gstr1(
    fr: Optional[str] = Query(None, alias="from"),
    to: Optional[str] = Query(None, alias="to"),
    fmt: str = "csv",
    _=Depends(require_role("admin")),
):
    rows = await _gst_sales_rows(fr, to, party_kind="any")
    return _gst_send(rows, GST_COLS, "gstr1-sales-register", fmt)

@api.get("/reports/b2b-sales")
async def report_b2b(
    fr: Optional[str] = Query(None, alias="from"),
    to: Optional[str] = Query(None, alias="to"),
    fmt: str = "csv",
    _=Depends(require_role("admin")),
):
    rows = await _gst_sales_rows(fr, to, party_kind="b2b")
    return _gst_send(rows, GST_COLS, "b2b-sales", fmt)

@api.get("/reports/b2c-sales")
async def report_b2c(
    fr: Optional[str] = Query(None, alias="from"),
    to: Optional[str] = Query(None, alias="to"),
    fmt: str = "csv",
    _=Depends(require_role("admin")),
):
    rows = await _gst_sales_rows(fr, to, party_kind="b2c")
    return _gst_send(rows, GST_COLS, "b2c-sales", fmt)

@api.get("/reports/hsn-summary")
async def report_hsn(
    fr: Optional[str] = Query(None, alias="from"),
    to: Optional[str] = Query(None, alias="to"),
    fmt: str = "csv",
    _=Depends(require_role("admin")),
):
    sales = await _filtered_sales(fr, to, None, None, None, None, None)
    prods = await db.products.find({}, {"_id": 0}).to_list(10000)
    pmap = {p["id"]: p for p in prods}
    agg = {}
    for s in sales:
        for it in s["items"]:
            p = pmap.get(it["product_id"], {})
            hsn = p.get("hsn_code") or "—"
            key = (hsn, p.get("unit", "pcs"), it.get("gst_percent", 0))
            line = it["qty"] * it["price"] - it["discount"]
            gst = line * (it.get("gst_percent", 0) / 100)
            d = agg.setdefault(key, {"hsn_code": hsn, "unit": key[1], "gst_percent": key[2],
                                     "qty": 0, "taxable": 0, "gst": 0})
            d["qty"] += it["qty"]
            d["taxable"] += line
            d["gst"] += gst
    rows = [{**v, "qty": round(v["qty"], 2), "taxable": round(v["taxable"], 2),
             "gst": round(v["gst"], 2), "total": round(v["taxable"] + v["gst"], 2)} for v in agg.values()]
    cols = ["hsn_code", "unit", "gst_percent", "qty", "taxable", "gst", "total"]
    return _gst_send(rows, cols, "hsn-summary", fmt)

@api.get("/reports/gst-rate-wise")
async def report_gst_rate(
    fr: Optional[str] = Query(None, alias="from"),
    to: Optional[str] = Query(None, alias="to"),
    fmt: str = "csv",
    _=Depends(require_role("admin")),
):
    sales = await _filtered_sales(fr, to, None, None, None, None, None)
    agg = {}
    for s in sales:
        for it in s["items"]:
            rate = it.get("gst_percent", 0)
            line = it["qty"] * it["price"] - it["discount"]
            gst = line * (rate / 100)
            d = agg.setdefault(rate, {"gst_percent": rate, "taxable": 0, "gst": 0, "qty": 0, "invoices": set()})
            d["taxable"] += line
            d["gst"] += gst
            d["qty"] += it["qty"]
            d["invoices"].add(s["number"])
    rows = []
    for v in sorted(agg.values(), key=lambda x: x["gst_percent"]):
        rows.append({"gst_percent": v["gst_percent"], "qty": round(v["qty"], 2),
                     "taxable": round(v["taxable"], 2), "gst": round(v["gst"], 2),
                     "total": round(v["taxable"] + v["gst"], 2), "invoice_count": len(v["invoices"])})
    cols = ["gst_percent", "qty", "taxable", "gst", "total", "invoice_count"]
    return _gst_send(rows, cols, "gst-rate-wise", fmt)

@api.get("/reports/gst-summary")
async def report_gst_summary(
    fr: Optional[str] = Query(None, alias="from"),
    to: Optional[str] = Query(None, alias="to"),
    _=Depends(require_role("admin")),
):
    sales = await _filtered_sales(fr, to, None, None, None, None, None)
    purchases = await _filtered_purchases(fr, to, None, None, None, None)
    taxable_sales = sum(s["subtotal"] for s in sales)
    gst_sales = sum(s["gst_total"] for s in sales)
    taxable_purch = sum(p["subtotal"] for p in purchases)
    gst_purch = sum(p["gst_total"] for p in purchases)
    return {
        "sales": {"taxable": round(taxable_sales, 2), "gst": round(gst_sales, 2),
                  "cgst": round(gst_sales / 2, 2), "sgst": round(gst_sales / 2, 2), "igst": 0,
                  "count": len(sales)},
        "purchases": {"taxable": round(taxable_purch, 2), "gst": round(gst_purch, 2),
                      "cgst": round(gst_purch / 2, 2), "sgst": round(gst_purch / 2, 2), "igst": 0,
                      "count": len(purchases)},
        "net_gst_payable": round(gst_sales - gst_purch, 2),
    }

@api.get("/reports/day-book")
async def report_daybook(
    fr: Optional[str] = Query(None, alias="from"),
    to: Optional[str] = Query(None, alias="to"),
    fmt: str = "csv",
    _=Depends(require_role("admin")),
):
    sales = await _filtered_sales(fr, to, None, None, None, None, None)
    purchases = await _filtered_purchases(fr, to, None, None, None, None)
    cash = await db.cash_entries.find({}, {"_id": 0}).to_list(10000)
    cash_r = [c for c in cash if _in_date_range(c["created_at"], fr, to)]

    rows = []
    for s in sales:
        rows.append({"date": s["created_at"][:10], "type": "Sale", "reference": s["number"],
                     "party": s["party_name"], "debit": 0, "credit": s["total"], "mode": s["payment_mode"]})
    for p in purchases:
        rows.append({"date": p["created_at"][:10], "type": "Purchase", "reference": p["number"],
                     "party": p["party_name"], "debit": p["total"], "credit": 0, "mode": p["payment_mode"]})
    for c in cash_r:
        rows.append({"date": c["created_at"][:10], "type": c["type"].capitalize(),
                     "reference": c.get("category", ""), "party": c.get("note", ""),
                     "debit": c["amount"] if c["type"] == "expense" else 0,
                     "credit": c["amount"] if c["type"] == "income" else 0, "mode": "cash"})
    rows.sort(key=lambda r: r["date"])
    cols = ["date", "type", "reference", "party", "debit", "credit", "mode"]
    if fmt == "json":
        return {"rows": rows, "cols": cols, "totals": {
            "debit": round(sum(r["debit"] for r in rows), 2),
            "credit": round(sum(r["credit"] for r in rows), 2),
            "count": len(rows),
        }}
    if fmt == "xlsx":
        return _stream(to_xlsx(rows, cols, "DayBook"), "xlsx", "day-book")
    return _stream(to_csv(rows, cols).encode(), "csv", "day-book")

@api.get("/reports/outstanding")
async def report_outstanding(
    party_type: str = "customer",  # customer | supplier
    fmt: str = "csv",
    _=Depends(require_role("admin")),
):
    if party_type == "customer":
        txs = await db.transactions.find({"type": "sale"}, {"_id": 0}).to_list(10000)
    else:
        txs = await db.transactions.find({"type": "purchase"}, {"_id": 0}).to_list(10000)
    parties = await db.parties.find({"type": party_type}, {"_id": 0}).to_list(10000)
    pmap = {p["id"]: p for p in parties}

    by_party = {}
    for t in txs:
        pid = t.get("party_id")
        if not pid:
            continue
        d = by_party.setdefault(pid, {"name": pmap.get(pid, {}).get("name", "Unknown"),
                                      "phone": pmap.get(pid, {}).get("phone", ""),
                                      "gst_number": pmap.get(pid, {}).get("gst_number", ""),
                                      "total_billed": 0, "total_paid": 0})
        d["total_billed"] += t["total"]
        if t["payment_mode"] != "credit":
            d["total_paid"] += t["total"]
    rows = []
    for v in by_party.values():
        outstanding = v["total_billed"] - v["total_paid"]
        if outstanding <= 0.01:
            continue
        rows.append({**v, "total_billed": round(v["total_billed"], 2),
                     "total_paid": round(v["total_paid"], 2), "outstanding": round(outstanding, 2)})
    rows.sort(key=lambda r: -r["outstanding"])
    cols = ["name", "phone", "gst_number", "total_billed", "total_paid", "outstanding"]
    if fmt == "json":
        return {"rows": rows, "cols": cols, "totals": {"outstanding": round(sum(r["outstanding"] for r in rows), 2), "count": len(rows)}}
    if fmt == "xlsx":
        return _stream(to_xlsx(rows, cols, f"{party_type}-outstanding"), "xlsx", f"{party_type}-outstanding")
    return _stream(to_csv(rows, cols).encode(), "csv", f"{party_type}-outstanding")

@api.get("/reports/payment-collection")
async def report_payment_collection(
    fr: Optional[str] = Query(None, alias="from"),
    to: Optional[str] = Query(None, alias="to"),
    fmt: str = "csv",
    _=Depends(require_role("admin")),
):
    sales = await _filtered_sales(fr, to, None, None, None, None, None)
    agg = {}
    for s in sales:
        m = s["payment_mode"]
        d = agg.setdefault(m, {"payment_mode": m, "count": 0, "total": 0})
        d["count"] += 1
        d["total"] += s["total"]
    rows = [{"payment_mode": v["payment_mode"].upper(), "count": v["count"], "total": round(v["total"], 2)}
            for v in agg.values()]
    cols = ["payment_mode", "count", "total"]
    if fmt == "json":
        return {"rows": rows, "cols": cols, "totals": {"total": round(sum(r["total"] for r in rows), 2), "count": sum(r["count"] for r in rows)}}
    if fmt == "xlsx":
        return _stream(to_xlsx(rows, cols, "PaymentCollection"), "xlsx", "payment-collection")
    return _stream(to_csv(rows, cols).encode(), "csv", "payment-collection")

# ------------------------------------------------------------------
# Notes
# ------------------------------------------------------------------
@api.get("/notes")
async def list_notes(user: dict = Depends(get_current_user)):
    if user["role"] == "admin":
        q = {}
    else:
        q = {"created_by_id": user["id"]}
    notes = await db.notes.find(q, {"_id": 0}).sort([("pinned", -1), ("created_at", -1)]).to_list(2000)
    return notes

@api.post("/notes")
async def create_note(data: NoteIn, user: dict = Depends(get_current_user)):
    n = Note(
        **data.model_dump(),
        created_by_id=user["id"], created_by_name=user["name"],
    ).model_dump()
    await db.notes.insert_one(n)
    n.pop("_id", None)
    return n

@api.put("/notes/{nid}")
async def update_note(nid: str, data: NoteIn, user: dict = Depends(get_current_user)):
    n = await db.notes.find_one({"id": nid})
    if not n:
        raise HTTPException(404, "Note not found")
    if user["role"] != "admin" and n["created_by_id"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    await db.notes.update_one({"id": nid}, {"$set": {**data.model_dump(), "updated_at": now_iso()}})
    out = await db.notes.find_one({"id": nid}, {"_id": 0})
    return out

@api.delete("/notes/{nid}")
async def delete_note(nid: str, user: dict = Depends(get_current_user)):
    n = await db.notes.find_one({"id": nid})
    if not n:
        raise HTTPException(404, "Note not found")
    if user["role"] != "admin" and n["created_by_id"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    await db.notes.delete_one({"id": nid})
    return {"ok": True}

# ------------------------------------------------------------------
# Settings
# ------------------------------------------------------------------
@api.get("/settings")
async def get_settings(_=Depends(get_current_user)):
    s = await db.settings.find_one({"id": "default"}, {"_id": 0})
    if not s:
        s = {"id": "default", **Settings().model_dump()}
        await db.settings.insert_one(s)
        s.pop("_id", None)
    return s

@api.put("/settings")
async def update_settings(data: Settings, _=Depends(require_role("admin"))):
    await db.settings.update_one({"id": "default"}, {"$set": data.model_dump()}, upsert=True)
    return {"ok": True}

# ------------------------------------------------------------------
# Tickets / Support
# ------------------------------------------------------------------
@api.get("/tickets")
async def list_tickets(user: dict = Depends(get_current_user)):
    q = {} if user["role"] == "admin" else {"created_by_id": user["id"]}
    return await db.tickets.find(q, {"_id": 0}).sort("created_at", -1).to_list(1000)

@api.post("/tickets")
async def create_ticket(data: TicketIn, user: dict = Depends(get_current_user)):
    t = Ticket(**data.model_dump(), created_by_id=user["id"], created_by_name=user["name"]).model_dump()
    await db.tickets.insert_one(t)
    t.pop("_id", None)
    return t

@api.put("/tickets/{tid}/status")
async def update_ticket_status(tid: str, status: str, _=Depends(require_role("admin"))):
    if status not in ("open", "in_progress", "resolved", "closed"):
        raise HTTPException(400, "Invalid status")
    await db.tickets.update_one({"id": tid}, {"$set": {"status": status, "updated_at": now_iso()}})
    return {"ok": True}

@api.delete("/tickets/{tid}")
async def delete_ticket(tid: str, user: dict = Depends(get_current_user)):
    t = await db.tickets.find_one({"id": tid})
    if not t:
        raise HTTPException(404, "Not found")
    if user["role"] != "admin" and t["created_by_id"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    await db.tickets.delete_one({"id": tid})
    return {"ok": True}

# ------------------------------------------------------------------
# Marketing — Campaigns & Analytics
# ------------------------------------------------------------------
@api.get("/marketing/campaigns")
async def list_campaigns(_=Depends(require_role("admin"))):
    return await db.campaigns.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)

@api.post("/marketing/campaigns")
async def create_campaign(data: CampaignIn, user: dict = Depends(require_role("admin"))):
    c = Campaign(**data.model_dump(), created_by_name=user["name"]).model_dump()
    await db.campaigns.insert_one(c)
    c.pop("_id", None)
    return c

@api.post("/marketing/campaigns/{cid}/send")
async def mark_campaign_sent(cid: str, count: int = 0, _=Depends(require_role("admin"))):
    await db.campaigns.update_one({"id": cid}, {"$set": {"sent_count": count}})
    return {"ok": True}

@api.delete("/marketing/campaigns/{cid}")
async def delete_campaign(cid: str, _=Depends(require_role("admin"))):
    await db.campaigns.delete_one({"id": cid})
    return {"ok": True}

@api.get("/marketing/analytics")
async def marketing_analytics(_=Depends(require_role("admin"))):
    sales = await db.transactions.find({"type": "sale"}, {"_id": 0}).to_list(20000)
    parties = await db.parties.find({"type": "customer"}, {"_id": 0}).to_list(10000)
    pmap = {p["id"]: p for p in parties}
    by_cust = {}
    for s in sales:
        pid = s.get("party_id")
        if not pid:
            continue
        d = by_cust.setdefault(pid, {"name": pmap.get(pid, {}).get("name", "Unknown"),
                                     "phone": pmap.get(pid, {}).get("phone", ""),
                                     "total": 0, "bills": 0, "last_date": ""})
        d["total"] += s["total"]
        d["bills"] += 1
        if s["created_at"] > d["last_date"]:
            d["last_date"] = s["created_at"]
    cust_list = list(by_cust.values())
    repeat = [c for c in cust_list if c["bills"] > 1]
    top = sorted(cust_list, key=lambda x: -x["total"])[:10]
    most_active = sorted(cust_list, key=lambda x: -x["bills"])[:10]
    # New customers: created in last 30 days
    now = datetime.now(timezone.utc)
    new_customers = [p for p in parties if parse_iso(p["created_at"]) > now - timedelta(days=30)]
    return {
        "total_customers": len(parties),
        "repeat_count": len(repeat),
        "new_count": len(new_customers),
        "top_customers": [{"name": t["name"], "total": round(t["total"], 2), "bills": t["bills"]} for t in top],
        "most_active": [{"name": t["name"], "bills": t["bills"], "total": round(t["total"], 2)} for t in most_active],
        "repeat_customers": [{"name": c["name"], "bills": c["bills"], "total": round(c["total"], 2)} for c in repeat][:20],
    }

# ------------------------------------------------------------------
# Public Online Store
# ------------------------------------------------------------------
@api.get("/store/{slug}")
async def public_store(slug: str):
    s = await db.settings.find_one({"id": "default"}, {"_id": 0})
    if not s or not s.get("online_store_enabled") or s.get("online_store_slug") != slug:
        raise HTTPException(404, "Store not found")
    products = await db.products.find({"status": {"$ne": False}}, {"_id": 0}).to_list(2000)
    categories = await db.categories.find({}, {"_id": 0}).to_list(500)
    public_settings = {
        "company_name": s.get("company_name"), "brand_name": s.get("brand_name"),
        "logo_url": s.get("logo_url"), "address": s.get("address"),
        "phone": s.get("phone"), "email": s.get("email"), "website": s.get("website"),
        "whatsapp_number": s.get("whatsapp_number") or s.get("phone"),
        "online_store_tagline": s.get("online_store_tagline", ""),
        "social_facebook": s.get("social_facebook"), "social_instagram": s.get("social_instagram"),
    }
    return {"settings": public_settings, "products": products, "categories": categories}

# ------------------------------------------------------------------
# Held bills
# ------------------------------------------------------------------
@api.get("/held-bills")
async def list_held(user: dict = Depends(get_current_user)):
    return await db.held_bills.find({"created_by_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)

@api.post("/held-bills")
async def hold_bill(data: HeldBillIn, user: dict = Depends(get_current_user)):
    b = {**data.model_dump(), "id": new_id(), "created_by_id": user["id"],
         "created_by_name": user["name"], "created_at": now_iso()}
    await db.held_bills.insert_one(b)
    b.pop("_id", None)
    return b

@api.delete("/held-bills/{bid}")
async def delete_held(bid: str, user: dict = Depends(get_current_user)):
    await db.held_bills.delete_one({"id": bid, "created_by_id": user["id"]})
    return {"ok": True}

# ------------------------------------------------------------------
# Seed
# ------------------------------------------------------------------
DEMO_USERS = [
    {"username": "admin", "name": "Admin User", "role": "admin", "password": "Admin@123"},
    {"username": "store", "name": "Store Manager", "role": "store_manager", "password": "Store@123"},
    {"username": "sales", "name": "Sales Person", "role": "sales_person", "password": "Sales@123"},
]

async def seed():
    # Users
    for u in DEMO_USERS:
        existing = await db.users.find_one({"username": u["username"]})
        if not existing:
            await db.users.insert_one({
                "id": new_id(), "username": u["username"], "name": u["name"],
                "role": u["role"], "password_hash": hash_password(u["password"]),
                "created_at": now_iso(),
            })

    # Settings
    if not await db.settings.find_one({"id": "default"}):
        await db.settings.insert_one({"id": "default", **Settings(company_name="Bright Mart Pvt Ltd",
                                                                    address="221B Baker Street, Mumbai",
                                                                    gst_number="27ABCDE1234F1Z5",
                                                                    phone="+91 9876543210",
                                                                    email="hello@brightmart.in").model_dump()})

    if await db.products.count_documents({}) > 0:
        return

    # Categories
    cats = ["Beverages", "Snacks", "Stationery", "Dairy", "Personal Care"]
    cat_ids = {}
    for n in cats:
        c = Category(name=n).model_dump()
        await db.categories.insert_one(c)
        cat_ids[n] = c["id"]

    # Products
    product_seeds = [
        ("Coca Cola 500ml", "Beverages", 25, 40, 12),
        ("Pepsi 500ml", "Beverages", 24, 40, 12),
        ("Lays Classic 50g", "Snacks", 15, 20, 5),
        ("Kurkure Masala 90g", "Snacks", 10, 20, 5),
        ("A4 Notebook", "Stationery", 30, 50, 12),
        ("Reynolds Pen", "Stationery", 5, 10, 12),
        ("Amul Milk 1L", "Dairy", 50, 64, 0),
        ("Britannia Cheese Cube", "Dairy", 80, 110, 5),
        ("Dove Soap", "Personal Care", 35, 55, 18),
        ("Colgate 200g", "Personal Care", 75, 105, 18),
        ("Maggi Noodles", "Snacks", 10, 14, 12),
        ("Oreo Biscuits", "Snacks", 18, 30, 5),
        ("Bisleri Water 1L", "Beverages", 12, 20, 5),
        ("Red Bull 250ml", "Beverages", 90, 125, 18),
        ("Sketch Pens 12 Set", "Stationery", 40, 75, 12),
        ("Stapler Small", "Stationery", 60, 95, 12),
        ("Paneer 200g", "Dairy", 70, 95, 5),
        ("Curd 400g", "Dairy", 25, 40, 0),
        ("Pears Soap", "Personal Care", 28, 42, 18),
        ("Head & Shoulders 180ml", "Personal Care", 145, 199, 18),
    ]
    for name, cat, pp, sp, gst in product_seeds:
        p = Product(name=name, sku=gen_sku(), category_id=cat_ids[cat],
                    purchase_price=pp, selling_price=sp, gst_percent=gst,
                    stock=random.randint(20, 80), min_stock=10,
                    brand="Generic").model_dump()
        await db.products.insert_one(p)

    # Customers
    cust = [
        ("Rohit Sharma", "9876512345"), ("Priya Iyer", "9988776655"),
        ("Aman Verma", "9123456789"), ("Sneha Kapoor", "9011223344"),
        ("Vikram Singh", "9876123450"), ("Anita Desai", "9876512311"),
        ("Karan Mehta", "9012876543"), ("Pooja Joshi", "9876543210"),
        ("Rahul Nair", "9988123456"), ("Ishita Roy", "9012345678"),
    ]
    for n, ph in cust:
        await db.parties.insert_one(Party(name=n, phone=ph, type="customer").model_dump())

    # Suppliers
    sup = [
        ("Mahesh Distributors", "9123450001"),
        ("Sunrise Wholesale", "9123450002"),
        ("Metro Cash & Carry", "9123450003"),
        ("Krishna Traders", "9123450004"),
        ("Bharat Suppliers", "9123450005"),
    ]
    for n, ph in sup:
        await db.parties.insert_one(Party(name=n, phone=ph, type="supplier").model_dump())

    # Cash entries
    for _ in range(10):
        await db.cash_entries.insert_one(CashEntry(
            type="income", amount=random.randint(500, 5000),
            category="Other Income", note="Demo entry").model_dump())
    for _ in range(15):
        await db.cash_entries.insert_one(CashEntry(
            type="expense", amount=random.randint(200, 3000),
            category=random.choice(["Rent", "Salary", "Electricity", "Misc"]),
            note="Demo entry").model_dump())

    # Some demo purchases
    all_prods = await db.products.find({}, {"_id": 0}).to_list(100)
    all_sups = await db.parties.find({"type": "supplier"}, {"_id": 0}).to_list(100)
    admin = await db.users.find_one({"username": "admin"})
    for i in range(15):
        chosen = random.sample(all_prods, 3)
        items = [TxItem(product_id=p["id"], name=p["name"], qty=random.randint(5, 20),
                        price=p["purchase_price"], gst_percent=p["gst_percent"]) for p in chosen]
        sup_party = random.choice(all_sups)
        data = TransactionIn(party_id=sup_party["id"], party_name=sup_party["name"],
                             items=items, payment_mode=random.choice(["cash", "credit"]))
        await _create_transaction("purchase", data, admin, "PUR")

    # Some demo sales
    all_custs = await db.parties.find({"type": "customer"}, {"_id": 0}).to_list(100)
    for i in range(30):
        chosen = random.sample(all_prods, random.randint(1, 4))
        items = [TxItem(product_id=p["id"], name=p["name"], qty=random.randint(1, 5),
                        price=p["selling_price"], gst_percent=p["gst_percent"]) for p in chosen]
        cust_party = random.choice(all_custs) if random.random() > 0.2 else None
        data = TransactionIn(
            party_id=cust_party["id"] if cust_party else None,
            party_name=cust_party["name"] if cust_party else "Walk-in",
            items=items, payment_mode=random.choice(["cash", "card", "upi"]))
        # backdate some
        tx = await _create_transaction("sale", data, admin, "INV")
        # Randomize date to spread over 14 days
        backdate = datetime.now(timezone.utc) - timedelta(days=random.randint(0, 13))
        await db.transactions.update_one({"id": tx["id"]}, {"$set": {"created_at": backdate.isoformat()}})

    logger.info("Seed complete.")

@app.on_event("startup")
async def startup():
    await seed()

@app.on_event("shutdown")
async def shutdown():
    client.close()

# Mount
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
