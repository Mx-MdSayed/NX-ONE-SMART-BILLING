"""
Backend API tests for Billing & Inventory MVP.
Covers: auth, role guards, products/categories CRUD, customers/suppliers,
POS sale flow + stock decrement, purchase flow + stock increment,
stock adjust, dashboard, reports, settings, users.
"""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://retail-dashboard-97.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


def _login(username, password):
    r = requests.post(f"{API}/auth/login", json={"username": username, "password": password}, timeout=20)
    assert r.status_code == 200, f"login failed for {username}: {r.status_code} {r.text}"
    j = r.json()
    assert "token" in j and "user" in j
    return j["token"], j["user"]


@pytest.fixture(scope="session")
def admin():
    tok, u = _login("admin", "Admin@123")
    return {"token": tok, "user": u, "h": {"Authorization": f"Bearer {tok}"}}


@pytest.fixture(scope="session")
def store():
    tok, u = _login("store", "Store@123")
    return {"token": tok, "user": u, "h": {"Authorization": f"Bearer {tok}"}}


@pytest.fixture(scope="session")
def sales():
    tok, u = _login("sales", "Sales@123")
    return {"token": tok, "user": u, "h": {"Authorization": f"Bearer {tok}"}}


# ---------------- AUTH ----------------
class TestAuth:
    def test_login_admin(self):
        tok, u = _login("admin", "Admin@123")
        assert u["role"] == "admin"
        assert u["username"] == "admin"
        assert isinstance(tok, str) and len(tok) > 20

    def test_login_store(self):
        _, u = _login("store", "Store@123")
        assert u["role"] == "store_manager"

    def test_login_sales(self):
        _, u = _login("sales", "Sales@123")
        assert u["role"] == "sales_person"

    def test_login_invalid(self):
        r = requests.post(f"{API}/auth/login", json={"username": "admin", "password": "wrong"})
        assert r.status_code == 401

    def test_me_requires_token(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_valid_token(self, admin):
        r = requests.get(f"{API}/auth/me", headers=admin["h"])
        assert r.status_code == 200
        assert r.json()["role"] == "admin"

    def test_dashboard_requires_auth(self):
        assert requests.get(f"{API}/dashboard").status_code == 401


# ---------------- ROLE GUARDS ----------------
class TestRoleGuards:
    def test_sales_cannot_create_product(self, sales):
        r = requests.post(f"{API}/products", json={"name": "X", "selling_price": 1}, headers=sales["h"])
        assert r.status_code == 403

    def test_sales_cannot_create_purchase(self, sales):
        r = requests.post(f"{API}/purchases", json={"items": []}, headers=sales["h"])
        assert r.status_code == 403

    def test_store_cannot_create_sale(self, store):
        r = requests.post(f"{API}/sales", json={"items": []}, headers=store["h"])
        assert r.status_code == 403

    def test_sales_cannot_list_users(self, sales):
        r = requests.get(f"{API}/users", headers=sales["h"])
        assert r.status_code == 403


# ---------------- CATEGORIES / PRODUCTS CRUD ----------------
class TestProducts:
    def test_categories_crud(self, admin):
        r = requests.post(f"{API}/categories", json={"name": "TEST_CAT"}, headers=admin["h"])
        assert r.status_code == 200
        cid = r.json()["id"]
        # update
        r2 = requests.put(f"{API}/categories/{cid}", json={"name": "TEST_CAT2"}, headers=admin["h"])
        assert r2.status_code == 200
        # list contains
        cats = requests.get(f"{API}/categories", headers=admin["h"]).json()
        assert any(c["id"] == cid and c["name"] == "TEST_CAT2" for c in cats)
        # delete
        assert requests.delete(f"{API}/categories/{cid}", headers=admin["h"]).status_code == 200

    def test_product_crud_and_auto_sku(self, admin):
        r = requests.post(f"{API}/products", json={"name": "TEST_PROD", "selling_price": 50, "purchase_price": 30, "stock": 10},
                          headers=admin["h"])
        assert r.status_code == 200
        p = r.json()
        assert p["sku"].startswith("SKU-")
        pid = p["id"]

        # GET to verify persistence
        listed = requests.get(f"{API}/products", headers=admin["h"]).json()
        assert any(x["id"] == pid for x in listed)

        # update
        r2 = requests.put(f"{API}/products/{pid}",
                          json={"name": "TEST_PROD2", "selling_price": 60, "purchase_price": 30, "stock": 10},
                          headers=admin["h"])
        assert r2.status_code == 200
        assert r2.json()["name"] == "TEST_PROD2"
        assert r2.json()["selling_price"] == 60

        # delete
        assert requests.delete(f"{API}/products/{pid}", headers=admin["h"]).status_code == 200

    def test_stock_adjust(self, admin):
        prods = requests.get(f"{API}/products", headers=admin["h"]).json()
        pid = prods[0]["id"]
        original = prods[0]["stock"]
        r = requests.post(f"{API}/products/{pid}/adjust",
                          json={"product_id": pid, "qty_change": 5, "reason": "test"},
                          headers=admin["h"])
        assert r.status_code == 200
        assert r.json()["new_stock"] == original + 5
        # revert
        requests.post(f"{API}/products/{pid}/adjust",
                      json={"product_id": pid, "qty_change": -5, "reason": "revert"},
                      headers=admin["h"])
        # history written
        hist = requests.get(f"{API}/stock-history", headers=admin["h"]).json()
        assert any(h["product_id"] == pid for h in hist)


# ---------------- CUSTOMERS / SUPPLIERS ----------------
class TestParties:
    def test_customer_crud(self, admin):
        r = requests.post(f"{API}/customers", json={"name": "TEST_CUST", "phone": "9999999999"}, headers=admin["h"])
        assert r.status_code == 200
        cid = r.json()["id"]
        lst = requests.get(f"{API}/customers", headers=admin["h"]).json()
        assert any(c["id"] == cid for c in lst)
        requests.put(f"{API}/customers/{cid}", json={"name": "TEST_CUST2"}, headers=admin["h"])
        assert requests.delete(f"{API}/customers/{cid}", headers=admin["h"]).status_code == 200

    def test_supplier_crud(self, admin):
        r = requests.post(f"{API}/suppliers", json={"name": "TEST_SUP"}, headers=admin["h"])
        assert r.status_code == 200
        sid = r.json()["id"]
        lst = requests.get(f"{API}/suppliers", headers=admin["h"]).json()
        assert any(c["id"] == sid for c in lst)
        assert requests.delete(f"{API}/suppliers/{sid}", headers=admin["h"]).status_code == 200


# ---------------- SALES / PURCHASES ----------------
class TestTransactions:
    def test_sale_creates_invoice_and_reduces_stock(self, admin):
        prods = requests.get(f"{API}/products", headers=admin["h"]).json()
        p = prods[0]
        before = p["stock"]
        payload = {
            "party_name": "Walk-in TEST",
            "items": [{"product_id": p["id"], "name": p["name"], "qty": 2,
                       "price": p["selling_price"], "gst_percent": p["gst_percent"], "discount": 0}],
            "payment_mode": "cash",
        }
        r = requests.post(f"{API}/sales", json=payload, headers=admin["h"])
        assert r.status_code == 200, r.text
        tx = r.json()
        assert tx["number"].startswith("INV-")
        assert tx["type"] == "sale"
        assert tx["total"] > 0

        # stock reduced
        p2 = next(x for x in requests.get(f"{API}/products", headers=admin["h"]).json() if x["id"] == p["id"])
        assert p2["stock"] == before - 2

        # cash entry created (cash mode)
        cash = requests.get(f"{API}/cash-entries", headers=admin["h"]).json()
        assert any(c.get("note", "").endswith(tx["number"]) for c in cash)

        # get sale
        g = requests.get(f"{API}/sales/{tx['id']}", headers=admin["h"])
        assert g.status_code == 200 and g.json()["number"] == tx["number"]

    def test_purchase_increases_stock(self, admin):
        prods = requests.get(f"{API}/products", headers=admin["h"]).json()
        p = prods[0]
        before = p["stock"]
        payload = {
            "party_name": "TEST_SUP",
            "items": [{"product_id": p["id"], "name": p["name"], "qty": 3,
                       "price": p["purchase_price"], "gst_percent": p["gst_percent"], "discount": 0}],
            "payment_mode": "cash",
        }
        r = requests.post(f"{API}/purchases", json=payload, headers=admin["h"])
        assert r.status_code == 200
        tx = r.json()
        assert tx["number"].startswith("PUR-")
        p2 = next(x for x in requests.get(f"{API}/products", headers=admin["h"]).json() if x["id"] == p["id"])
        assert p2["stock"] == before + 3


# ---------------- DASHBOARD ----------------
class TestDashboard:
    def test_dashboard_fields(self, admin):
        r = requests.get(f"{API}/dashboard", headers=admin["h"])
        assert r.status_code == 200
        d = r.json()
        for k in ["today_sales", "today_profit", "monthly_revenue", "cash_balance",
                  "inventory_value", "trend", "top_products", "low_stock_items",
                  "recent_sales", "recent_purchases"]:
            assert k in d, f"missing {k}"
        assert isinstance(d["trend"], list) and len(d["trend"]) == 14


# ---------------- REPORTS ----------------
class TestReports:
    def test_reports_csv(self, admin):
        for ep in ["sales", "purchases", "inventory"]:
            r = requests.get(f"{API}/reports/{ep}", headers=admin["h"])
            assert r.status_code == 200
            assert "," in r.text  # has csv header

    def test_profit_loss(self, admin):
        r = requests.get(f"{API}/reports/profit-loss", headers=admin["h"])
        assert r.status_code == 200
        j = r.json()
        for k in ["revenue", "cogs", "gross_profit", "expenses", "net_profit"]:
            assert k in j


# ---------------- SETTINGS / USERS ----------------
class TestSettingsAndUsers:
    def test_settings_get(self, admin):
        r = requests.get(f"{API}/settings", headers=admin["h"])
        assert r.status_code == 200
        assert "company_name" in r.json()

    def test_settings_put_admin_only(self, admin, sales):
        s = requests.get(f"{API}/settings", headers=admin["h"]).json()
        s.pop("id", None)
        s["company_name"] = "TEST_CO"
        r = requests.put(f"{API}/settings", json=s, headers=admin["h"])
        assert r.status_code == 200
        r2 = requests.put(f"{API}/settings", json=s, headers=sales["h"])
        assert r2.status_code == 403

    def test_users_list_and_self_delete_blocked(self, admin):
        r = requests.get(f"{API}/users", headers=admin["h"])
        assert r.status_code == 200
        users = r.json()
        assert len(users) >= 3
        admin_id = admin["user"]["id"]
        r2 = requests.delete(f"{API}/users/{admin_id}", headers=admin["h"])
        assert r2.status_code == 400

    def test_seed_data_present(self, admin):
        products = requests.get(f"{API}/products", headers=admin["h"]).json()
        custs = requests.get(f"{API}/customers", headers=admin["h"]).json()
        sups = requests.get(f"{API}/suppliers", headers=admin["h"]).json()
        assert len(products) >= 20
        assert len(custs) >= 10
        assert len(sups) >= 5
