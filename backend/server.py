from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import logging
import random
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

import bcrypt
import jwt
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request
from fastapi.responses import PlainTextResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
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
    company_name: str = "My Business"
    logo_url: str = ""
    address: str = ""
    gst_number: str = ""
    phone: str = ""
    email: str = ""
    currency: str = "INR"
    currency_symbol: str = "₹"
    invoice_footer: str = "Thank you for your business!"
    invoice_template: Literal["tally", "simple"] = "tally"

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
async def dashboard(_=Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    today_start = datetime(now.year, now.month, now.day, tzinfo=timezone.utc)
    month_start = datetime(now.year, now.month, 1, tzinfo=timezone.utc)

    sales = await db.transactions.find({"type": "sale"}, {"_id": 0}).to_list(5000)
    purchases = await db.transactions.find({"type": "purchase"}, {"_id": 0}).to_list(5000)
    products = await db.products.find({}, {"_id": 0}).to_list(5000)
    cash = await db.cash_entries.find({}, {"_id": 0}).to_list(5000)

    today_sales = sum(s["total"] for s in sales if parse_iso(s["created_at"]) >= today_start)
    today_purchase = sum(p["total"] for p in purchases if parse_iso(p["created_at"]) >= today_start)
    monthly_revenue = sum(s["total"] for s in sales if parse_iso(s["created_at"]) >= month_start)

    # profit (selling - cost) for today
    today_profit = 0.0
    pmap = {p["id"]: p for p in products}
    for s in sales:
        if parse_iso(s["created_at"]) >= today_start:
            for it in s["items"]:
                pp = pmap.get(it["product_id"], {}).get("purchase_price", 0)
                today_profit += (it["price"] - pp) * it["qty"] - it["discount"]

    cash_balance = sum(c["amount"] for c in cash if c["type"] == "income") - sum(c["amount"] for c in cash if c["type"] == "expense")
    inventory_value = sum(p["stock"] * p["purchase_price"] for p in products)
    low_stock = [p for p in products if 0 < p["stock"] <= p["min_stock"]]
    out_of_stock = [p for p in products if p["stock"] <= 0]

    # Sales trend last 14 days
    trend = []
    for i in range(13, -1, -1):
        d = today_start - timedelta(days=i)
        d_end = d + timedelta(days=1)
        day_sales = sum(s["total"] for s in sales if d <= parse_iso(s["created_at"]) < d_end)
        day_purch = sum(p["total"] for p in purchases if d <= parse_iso(p["created_at"]) < d_end)
        trend.append({"date": d.strftime("%d %b"), "sales": round(day_sales, 2), "purchase": round(day_purch, 2)})

    # Top selling products (by qty)
    qty_map = {}
    for s in sales:
        for it in s["items"]:
            qty_map[it["product_id"]] = qty_map.get(it["product_id"], 0) + it["qty"]
    top = sorted(qty_map.items(), key=lambda x: -x[1])[:5]
    top_products = [{"name": pmap.get(pid, {}).get("name", "Unknown"), "qty": q} for pid, q in top]

    # Dead stock (no sales)
    sold_ids = set(qty_map.keys())
    dead = [{"name": p["name"], "stock": p["stock"]} for p in products if p["id"] not in sold_ids][:5]

    return {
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
        "dead_stock": dead,
        "recent_sales": sorted(sales, key=lambda x: x["created_at"], reverse=True)[:5],
        "recent_purchases": sorted(purchases, key=lambda x: x["created_at"], reverse=True)[:5],
    }

# ------------------------------------------------------------------
# Reports (CSV exports)
# ------------------------------------------------------------------
def to_csv(rows: List[dict], cols: List[str]) -> str:
    out = [",".join(cols)]
    for r in rows:
        out.append(",".join(str(r.get(c, "")).replace(",", " ") for c in cols))
    return "\n".join(out)

@api.get("/reports/sales", response_class=PlainTextResponse)
async def report_sales(_=Depends(require_role("admin", "store_manager"))):
    sales = await db.transactions.find({"type": "sale"}, {"_id": 0}).to_list(5000)
    rows = [{"number": s["number"], "date": s["created_at"][:10], "customer": s["party_name"],
             "customer_type": s.get("customer_type", "retail"),
             "subtotal": s["subtotal"], "gst": s["gst_total"], "discount": s["discount"],
             "total": s["total"], "payment": s["payment_mode"]} for s in sales]
    return to_csv(rows, ["number", "date", "customer", "customer_type", "subtotal", "gst", "discount", "total", "payment"])

@api.get("/reports/purchases", response_class=PlainTextResponse)
async def report_purchases(_=Depends(require_role("admin", "store_manager"))):
    rows = await db.transactions.find({"type": "purchase"}, {"_id": 0}).to_list(5000)
    rows = [{"number": s["number"], "date": s["created_at"][:10], "supplier": s["party_name"],
             "subtotal": s["subtotal"], "gst": s["gst_total"], "total": s["total"]} for s in rows]
    return to_csv(rows, ["number", "date", "supplier", "subtotal", "gst", "total"])

@api.get("/reports/inventory", response_class=PlainTextResponse)
async def report_inventory(_=Depends(require_role("admin", "store_manager"))):
    rows = await db.products.find({}, {"_id": 0}).to_list(5000)
    rows = [{"sku": p["sku"], "name": p["name"], "stock": p["stock"],
             "purchase_price": p["purchase_price"], "selling_price": p["selling_price"],
             "value": round(p["stock"] * p["purchase_price"], 2)} for p in rows]
    return to_csv(rows, ["sku", "name", "stock", "purchase_price", "selling_price", "value"])

@api.get("/reports/profit-loss")
async def profit_loss(_=Depends(require_role("admin"))):
    sales = await db.transactions.find({"type": "sale"}, {"_id": 0}).to_list(5000)
    products = await db.products.find({}, {"_id": 0}).to_list(5000)
    pmap = {p["id"]: p for p in products}
    revenue = sum(s["total"] for s in sales)
    cogs = 0
    for s in sales:
        for it in s["items"]:
            cogs += pmap.get(it["product_id"], {}).get("purchase_price", 0) * it["qty"]
    expenses = sum(c["amount"] for c in await db.cash_entries.find({"type": "expense"}, {"_id": 0}).to_list(5000))
    return {"revenue": round(revenue, 2), "cogs": round(cogs, 2),
            "gross_profit": round(revenue - cogs, 2), "expenses": round(expenses, 2),
            "net_profit": round(revenue - cogs - expenses, 2)}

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
