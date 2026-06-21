"""
Backend API tests for NX-One Billing & Inventory.
Iteration 3 - extends prior pytest with:
  - Dashboard date-range params (from / to) returning range_* / fast_moving / slow_moving / dead_stock
  - Reports filters + fmt=json/csv/xlsx
  - Notes CRUD with role rules (admin sees all; others own; admin override)
"""
import os
import io
import pytest
import requests
from datetime import datetime, timedelta, timezone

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
        r2 = requests.put(f"{API}/categories/{cid}", json={"name": "TEST_CAT2"}, headers=admin["h"])
        assert r2.status_code == 200
        cats = requests.get(f"{API}/categories", headers=admin["h"]).json()
        assert any(c["id"] == cid and c["name"] == "TEST_CAT2" for c in cats)
        assert requests.delete(f"{API}/categories/{cid}", headers=admin["h"]).status_code == 200

    def test_product_crud_and_auto_sku(self, admin):
        r = requests.post(f"{API}/products", json={"name": "TEST_PROD", "selling_price": 50, "purchase_price": 30, "stock": 10},
                          headers=admin["h"])
        assert r.status_code == 200
        p = r.json()
        assert p["sku"].startswith("SKU-")
        pid = p["id"]
        listed = requests.get(f"{API}/products", headers=admin["h"]).json()
        assert any(x["id"] == pid for x in listed)
        r2 = requests.put(f"{API}/products/{pid}",
                          json={"name": "TEST_PROD2", "selling_price": 60, "purchase_price": 30, "stock": 10},
                          headers=admin["h"])
        assert r2.status_code == 200
        assert r2.json()["name"] == "TEST_PROD2"
        assert r2.json()["selling_price"] == 60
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
        requests.post(f"{API}/products/{pid}/adjust",
                      json={"product_id": pid, "qty_change": -5, "reason": "revert"},
                      headers=admin["h"])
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
        p2 = next(x for x in requests.get(f"{API}/products", headers=admin["h"]).json() if x["id"] == p["id"])
        assert p2["stock"] == before - 2
        cash = requests.get(f"{API}/cash-entries", headers=admin["h"]).json()
        assert any(c.get("note", "").endswith(tx["number"]) for c in cash)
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


# ---------------- DASHBOARD (existing + new range) ----------------
class TestDashboard:
    def test_dashboard_fields(self, admin):
        r = requests.get(f"{API}/dashboard", headers=admin["h"])
        assert r.status_code == 200
        d = r.json()
        for k in ["today_sales", "today_profit", "monthly_revenue", "cash_balance",
                  "inventory_value", "trend", "top_products", "low_stock_items",
                  "recent_sales", "recent_purchases",
                  # new iteration-3 keys
                  "range", "range_sales", "range_purchase", "range_profit", "range_loss",
                  "fast_moving", "slow_moving", "dead_stock"]:
            assert k in d, f"missing {k}"
        # default range is last 30 days
        assert d["range"]["days"] in range(1, 61)
        assert isinstance(d["trend"], list) and 1 <= len(d["trend"]) <= 60
        assert isinstance(d["fast_moving"], list)
        assert isinstance(d["slow_moving"], list)
        assert isinstance(d["dead_stock"], list)

    def test_dashboard_date_range_filters_sales(self, admin):
        """Passing ?from=&to= must restrict range_sales to that window."""
        # 1) Create a sale TODAY
        prods = requests.get(f"{API}/products", headers=admin["h"]).json()
        p = prods[0]
        payload = {
            "party_name": "TEST_DASH_RANGE",
            "items": [{"product_id": p["id"], "name": p["name"], "qty": 1,
                       "price": p["selling_price"], "gst_percent": p["gst_percent"], "discount": 0}],
            "payment_mode": "cash",
        }
        r = requests.post(f"{API}/sales", json=payload, headers=admin["h"])
        assert r.status_code == 200

        # 2) future-only range (tomorrow..tomorrow+1) -> expect range_sales = 0
        tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat()
        day_after = (datetime.now(timezone.utc) + timedelta(days=2)).date().isoformat()
        r1 = requests.get(f"{API}/dashboard", params={"from": tomorrow, "to": day_after}, headers=admin["h"])
        assert r1.status_code == 200
        d1 = r1.json()
        assert d1["range_sales"] == 0
        assert d1["range_purchase"] == 0
        assert d1["range_profit"] == 0 or d1["range_loss"] >= 0

        # 3) today-only range -> should contain at least our sale total
        today = datetime.now(timezone.utc).date().isoformat()
        r2 = requests.get(f"{API}/dashboard", params={"from": today, "to": today}, headers=admin["h"])
        assert r2.status_code == 200
        d2 = r2.json()
        assert d2["range_sales"] > 0
        assert d2["range"]["from"] == today
        assert d2["range"]["to"] == today


# ---------------- REPORTS (legacy CSV + new fmt/filters) ----------------
class TestReports:
    def test_reports_csv_default(self, admin):
        """Default (no fmt) still returns CSV - backward compat."""
        for ep in ["sales", "purchases", "inventory"]:
            r = requests.get(f"{API}/reports/{ep}", headers=admin["h"])
            assert r.status_code == 200
            assert "," in r.text  # csv header present
            assert "text/plain" in r.headers.get("content-type", "")

    def test_reports_sales_json_shape(self, admin):
        r = requests.get(f"{API}/reports/sales", params={"fmt": "json"}, headers=admin["h"])
        assert r.status_code == 200
        j = r.json()
        assert set(["rows", "cols", "totals"]).issubset(j.keys())
        assert "customer_type" in j["cols"]
        assert "user" in j["cols"]
        assert isinstance(j["totals"]["total"], (int, float))
        assert j["totals"]["count"] == len(j["rows"])

    def test_reports_sales_xlsx_content_type(self, admin):
        r = requests.get(f"{API}/reports/sales", params={"fmt": "xlsx"}, headers=admin["h"])
        assert r.status_code == 200
        ct = r.headers.get("content-type", "")
        assert "spreadsheetml.sheet" in ct, f"unexpected content-type {ct}"
        # xlsx files start with PK zip magic
        assert r.content[:2] == b"PK"
        assert "sales-report.xlsx" in r.headers.get("content-disposition", "")

    def test_reports_sales_filter_payment_mode(self, admin):
        # 'credit' might or might not exist - just make sure response narrows
        all_r = requests.get(f"{API}/reports/sales", params={"fmt": "json"}, headers=admin["h"]).json()
        filt = requests.get(f"{API}/reports/sales",
                            params={"fmt": "json", "payment_mode": "cash"},
                            headers=admin["h"]).json()
        assert filt["totals"]["count"] <= all_r["totals"]["count"]
        for row in filt["rows"]:
            assert row["payment"] == "cash"

    def test_reports_sales_filter_future_range_returns_empty(self, admin):
        future = (datetime.now(timezone.utc) + timedelta(days=10)).date().isoformat()
        j = requests.get(f"{API}/reports/sales",
                         params={"fmt": "json", "from": future, "to": future},
                         headers=admin["h"]).json()
        assert j["totals"]["count"] == 0
        assert j["rows"] == []

    def test_reports_purchases_xlsx(self, admin):
        r = requests.get(f"{API}/reports/purchases", params={"fmt": "xlsx"}, headers=admin["h"])
        assert r.status_code == 200
        assert "spreadsheetml.sheet" in r.headers.get("content-type", "")

    def test_reports_inventory_stock_status_filter(self, admin):
        r_all = requests.get(f"{API}/reports/inventory", params={"fmt": "json"}, headers=admin["h"]).json()
        r_low = requests.get(f"{API}/reports/inventory",
                             params={"fmt": "json", "stock_status": "low"},
                             headers=admin["h"]).json()
        r_out = requests.get(f"{API}/reports/inventory",
                             params={"fmt": "json", "stock_status": "out"},
                             headers=admin["h"]).json()
        assert r_low["totals"]["count"] <= r_all["totals"]["count"]
        assert r_out["totals"]["count"] <= r_all["totals"]["count"]
        for row in r_out["rows"]:
            assert row["stock"] <= 0

    def test_profit_loss_with_range(self, admin):
        r = requests.get(f"{API}/reports/profit-loss", headers=admin["h"])
        assert r.status_code == 200
        j = r.json()
        for k in ["revenue", "cogs", "gross_profit", "expenses", "net_profit"]:
            assert k in j
        # future-only range -> revenue=0
        future = (datetime.now(timezone.utc) + timedelta(days=10)).date().isoformat()
        r2 = requests.get(f"{API}/reports/profit-loss",
                          params={"from": future, "to": future}, headers=admin["h"])
        assert r2.status_code == 200
        assert r2.json()["revenue"] == 0
        assert r2.json()["cogs"] == 0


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


# ---------------- POS ENHANCEMENTS (discount_type, customer_type) ----------------
class TestPOSEnhancements:
    def _build_item(self, product, qty=1):
        return {"product_id": product["id"], "name": product["name"], "qty": qty,
                "price": product["selling_price"], "gst_percent": product["gst_percent"], "discount": 0}

    def test_sale_percent_discount_computes_on_subtotal_plus_gst(self, admin):
        r = requests.post(f"{API}/products", json={
            "name": "TEST_POS_PROD", "selling_price": 100, "purchase_price": 50,
            "gst_percent": 18, "stock": 100
        }, headers=admin["h"])
        assert r.status_code == 200
        p = r.json()
        try:
            payload = {
                "party_name": "Walk-in TEST",
                "items": [self._build_item(p, qty=1)],
                "discount": 10, "discount_type": "percent",
                "customer_type": "retail", "payment_mode": "cash",
            }
            sr = requests.post(f"{API}/sales", json=payload, headers=admin["h"])
            assert sr.status_code == 200, sr.text
            tx = sr.json()
            assert tx["subtotal"] == 100
            assert tx["gst_total"] == 18
            assert tx["discount"] == 11.80
            assert tx["total"] == 106.20
            assert tx["discount_type"] == "percent"
            assert tx["customer_type"] == "retail"
            g = requests.get(f"{API}/sales/{tx['id']}", headers=admin["h"]).json()
            assert g["discount_type"] == "percent"
            assert g["discount"] == 11.80
            assert g["total"] == 106.20
        finally:
            requests.delete(f"{API}/products/{p['id']}", headers=admin["h"])

    def test_sale_wholesale_customer_type_persists(self, admin):
        prods = requests.get(f"{API}/products", headers=admin["h"]).json()
        p = prods[0]
        payload = {
            "party_name": "Wholesale TEST",
            "items": [self._build_item(p, qty=1)],
            "discount": 0, "customer_type": "wholesale", "payment_mode": "cash",
        }
        r = requests.post(f"{API}/sales", json=payload, headers=admin["h"])
        assert r.status_code == 200
        tx = r.json()
        assert tx["customer_type"] == "wholesale"
        assert tx["discount_type"] == "amount"
        g = requests.get(f"{API}/sales/{tx['id']}", headers=admin["h"]).json()
        assert g["customer_type"] == "wholesale"

    def test_sale_backward_compatible_defaults(self, admin):
        prods = requests.get(f"{API}/products", headers=admin["h"]).json()
        p = prods[0]
        payload = {"party_name": "Walk-in TEST BC", "items": [self._build_item(p, qty=1)], "payment_mode": "cash"}
        r = requests.post(f"{API}/sales", json=payload, headers=admin["h"])
        assert r.status_code == 200, r.text
        tx = r.json()
        assert tx["discount_type"] == "amount"
        assert tx["customer_type"] == "retail"

    def test_sales_csv_includes_customer_type_and_user(self, admin):
        r = requests.get(f"{API}/reports/sales", headers=admin["h"])
        assert r.status_code == 200
        header = r.text.split("\n", 1)[0]
        expected = "number,date,customer,customer_type,subtotal,gst,discount,total,payment,user"
        assert header == expected, f"CSV header mismatch: got '{header}'"

    def test_quick_add_customer_by_sales_role_and_use_in_sale(self, sales):
        cust_payload = {"name": "TEST_QUICKADD", "phone": "9000000001",
                        "gst_number": "27ABCDE9999Z1Z5", "address": "Test St"}
        rc = requests.post(f"{API}/customers", json=cust_payload, headers=sales["h"])
        assert rc.status_code == 200, rc.text
        cust = rc.json()
        cust_id = cust["id"]
        prods = requests.get(f"{API}/products", headers=sales["h"]).json()
        p = prods[0]
        sale_payload = {
            "party_id": cust_id, "party_name": cust["name"],
            "items": [{"product_id": p["id"], "name": p["name"], "qty": 1,
                       "price": p["selling_price"], "gst_percent": p["gst_percent"], "discount": 0}],
            "discount": 0, "discount_type": "amount",
            "customer_type": "retail", "payment_mode": "cash",
        }
        rs = requests.post(f"{API}/sales", json=sale_payload, headers=sales["h"])
        assert rs.status_code == 200, rs.text
        tx = rs.json()
        assert tx["party_id"] == cust_id


# ---------------- NOTES (Iteration 3 new) ----------------
class TestNotes:
    """Notes CRUD with role rules:
       - admin sees ALL, can edit/delete ANY
       - store_manager / sales_person see only their own
       - everyone can CREATE
       - unauth = 401
    """

    def test_notes_requires_auth(self):
        assert requests.get(f"{API}/notes").status_code == 401
        assert requests.post(f"{API}/notes", json={"title": "x"}).status_code == 401

    def test_notes_admin_sees_all_and_can_override(self, admin, sales):
        # admin creates one
        ra = requests.post(f"{API}/notes",
                           json={"title": "TEST_AdminNote", "body": "by admin", "priority": "high"},
                           headers=admin["h"])
        assert ra.status_code == 200, ra.text
        admin_note = ra.json()
        assert admin_note["created_by_id"] == admin["user"]["id"]
        assert admin_note["title"] == "TEST_AdminNote"

        # sales creates one
        rs = requests.post(f"{API}/notes",
                           json={"title": "TEST_SalesNote", "body": "by sales", "priority": "medium"},
                           headers=sales["h"])
        assert rs.status_code == 200, rs.text
        sales_note = rs.json()
        assert sales_note["created_by_id"] == sales["user"]["id"]

        # admin GET returns BOTH
        all_for_admin = requests.get(f"{API}/notes", headers=admin["h"]).json()
        ids = {n["id"] for n in all_for_admin}
        assert admin_note["id"] in ids
        assert sales_note["id"] in ids

        # sales GET returns ONLY sales' note (not admin's)
        for_sales = requests.get(f"{API}/notes", headers=sales["h"]).json()
        sids = {n["id"] for n in for_sales}
        assert sales_note["id"] in sids
        assert admin_note["id"] not in sids
        # all visible notes must belong to sales
        for n in for_sales:
            assert n["created_by_id"] == sales["user"]["id"]

        # sales CANNOT edit admin's note → 403
        rput = requests.put(f"{API}/notes/{admin_note['id']}",
                            json={"title": "hack", "body": "x"},
                            headers=sales["h"])
        assert rput.status_code == 403

        # sales CANNOT delete admin's note → 403
        rdel = requests.delete(f"{API}/notes/{admin_note['id']}", headers=sales["h"])
        assert rdel.status_code == 403

        # admin CAN edit sales' note (override)
        rput2 = requests.put(f"{API}/notes/{sales_note['id']}",
                             json={"title": "TEST_SalesNote_edited", "body": "by admin",
                                   "priority": "high"},
                             headers=admin["h"])
        assert rput2.status_code == 200
        assert rput2.json()["title"] == "TEST_SalesNote_edited"

        # admin CAN delete sales' note
        rd2 = requests.delete(f"{API}/notes/{sales_note['id']}", headers=admin["h"])
        assert rd2.status_code == 200

        # cleanup admin's own note
        requests.delete(f"{API}/notes/{admin_note['id']}", headers=admin["h"])

    def test_notes_owner_can_edit_own(self, sales):
        r = requests.post(f"{API}/notes",
                          json={"title": "TEST_OwnEdit", "body": "v1"},
                          headers=sales["h"])
        assert r.status_code == 200
        nid = r.json()["id"]
        try:
            r2 = requests.put(f"{API}/notes/{nid}",
                              json={"title": "TEST_OwnEdit_v2", "body": "v2",
                                    "priority": "low"},
                              headers=sales["h"])
            assert r2.status_code == 200
            assert r2.json()["title"] == "TEST_OwnEdit_v2"
            # GET verifies persistence
            lst = requests.get(f"{API}/notes", headers=sales["h"]).json()
            assert any(n["id"] == nid and n["title"] == "TEST_OwnEdit_v2" for n in lst)
        finally:
            requests.delete(f"{API}/notes/{nid}", headers=sales["h"])

    def test_notes_404_for_missing(self, admin):
        r = requests.put(f"{API}/notes/does-not-exist",
                         json={"title": "x", "body": "y"}, headers=admin["h"])
        assert r.status_code == 404
        r2 = requests.delete(f"{API}/notes/does-not-exist", headers=admin["h"])
        assert r2.status_code == 404


# ---------------- Iteration 4: Product hsn_code, Settings expansion, CA Reports, Invoice prefix ----------------

# Product hsn_code field
class TestProductHsnCode:
    def test_product_create_with_hsn_code_and_get(self, admin):
        r = requests.post(f"{API}/products",
                          json={"name": "TEST_HSN_Prod", "hsn_code": "1905",
                                "purchase_price": 10, "selling_price": 20, "gst_percent": 12},
                          headers=admin["h"])
        assert r.status_code == 200, r.text
        p = r.json()
        pid = p["id"]
        assert p["hsn_code"] == "1905"
        try:
            # GET list verifies persistence
            lst = requests.get(f"{API}/products", headers=admin["h"]).json()
            found = next((x for x in lst if x["id"] == pid), None)
            assert found is not None
            assert found["hsn_code"] == "1905"
        finally:
            requests.delete(f"{API}/products/{pid}", headers=admin["h"])

    def test_product_hsn_code_optional_default_empty(self, admin):
        r = requests.post(f"{API}/products",
                          json={"name": "TEST_NoHSN", "purchase_price": 5, "selling_price": 9},
                          headers=admin["h"])
        assert r.status_code == 200
        p = r.json()
        try:
            assert p["hsn_code"] == ""
        finally:
            requests.delete(f"{API}/products/{p['id']}", headers=admin["h"])


# Settings expansion: brand/banking/upi/pan/etc
class TestSettingsExpanded:
    def test_settings_put_expanded_payload_persists(self, admin):
        # GET current then expanded PUT
        original = requests.get(f"{API}/settings", headers=admin["h"]).json()
        payload = {
            **{k: v for k, v in original.items() if k != "id"},
            "company_name": original.get("company_name", "Bright Mart Pvt Ltd"),
            "brand_name": "NX",
            "logo_url": "https://example.com/logo.png",
            "brand_logo_url": "https://example.com/brand.png",
            "favicon_url": "https://example.com/fav.ico",
            "pan_number": "ABCDE1234F",
            "website": "https://nxone.com",
            "bank_name": "HDFC Bank",
            "bank_account_holder": "Bright Mart",
            "bank_account_number": "1234567890",
            "ifsc_code": "HDFC0001234",
            "bank_branch": "Mumbai Main",
            "upi_id": "brightmart@upi",
            "qr_code_url": "https://example.com/qr.png",
            "invoice_prefix": "INV",
            "purchase_prefix": "PUR",
            "signature_url": "https://example.com/sig.png",
            "default_gst": 18,
            "financial_year": "2025-26",
        }
        try:
            r = requests.put(f"{API}/settings", json=payload, headers=admin["h"])
            assert r.status_code == 200, r.text
            g = requests.get(f"{API}/settings", headers=admin["h"]).json()
            # Verify all the new fields round-trip
            assert g["brand_name"] == "NX"
            assert g["pan_number"] == "ABCDE1234F"
            assert g["website"] == "https://nxone.com"
            assert g["bank_name"] == "HDFC Bank"
            assert g["bank_account_holder"] == "Bright Mart"
            assert g["bank_account_number"] == "1234567890"
            assert g["ifsc_code"] == "HDFC0001234"
            assert g["bank_branch"] == "Mumbai Main"
            assert g["upi_id"] == "brightmart@upi"
            assert g["qr_code_url"] == "https://example.com/qr.png"
            assert g["invoice_prefix"] == "INV"
            assert g["purchase_prefix"] == "PUR"
            assert g["signature_url"] == "https://example.com/sig.png"
            assert g["financial_year"] == "2025-26"
        finally:
            # Restore originals (best effort)
            restore = {k: v for k, v in original.items() if k != "id"}
            requests.put(f"{API}/settings", json=restore, headers=admin["h"])

    def test_settings_invoice_prefix_applied_to_new_sale(self, admin):
        original = requests.get(f"{API}/settings", headers=admin["h"]).json()
        base = {k: v for k, v in original.items() if k != "id"}
        try:
            # Set NXI prefix
            payload = {**base, "invoice_prefix": "NXI"}
            r = requests.put(f"{API}/settings", json=payload, headers=admin["h"])
            assert r.status_code == 200
            # Create a quick sale
            prods = requests.get(f"{API}/products", headers=admin["h"]).json()
            assert prods, "Need a product to test sale"
            p = prods[0]
            sale = {
                "party_name": "TEST_PrefixCustomer",
                "items": [{"product_id": p["id"], "name": p["name"], "qty": 1,
                           "price": p["selling_price"], "gst_percent": p["gst_percent"]}],
                "payment_mode": "cash",
            }
            sr = requests.post(f"{API}/sales", json=sale, headers=admin["h"])
            assert sr.status_code == 200, sr.text
            number = sr.json()["number"]
            assert number.startswith("NXI-"), f"expected NXI- prefix, got {number}"
            # Cleanup the test sale (admin can delete)
            requests.delete(f"{API}/sales/{sr.json()['id']}", headers=admin["h"])
        finally:
            # Restore prefix to INV
            requests.put(f"{API}/settings", json={**base, "invoice_prefix": "INV"}, headers=admin["h"])
            after = requests.get(f"{API}/settings", headers=admin["h"]).json()
            assert after["invoice_prefix"] == "INV"


# CA / GST Reports
GST_EXPECTED_COLS = ["invoice_number", "invoice_date", "customer", "customer_gstin", "customer_type",
                     "taxable_value", "cgst", "sgst", "igst", "total_gst", "discount",
                     "invoice_total", "payment", "payment_status"]


class TestCAReports:
    def test_gstr1_json_shape_and_totals(self, admin):
        r = requests.get(f"{API}/reports/gstr1?fmt=json", headers=admin["h"])
        assert r.status_code == 200, r.text
        j = r.json()
        assert "rows" in j and "cols" in j and "totals" in j
        assert j["cols"] == GST_EXPECTED_COLS
        assert {"taxable", "gst", "total", "count"}.issubset(j["totals"].keys())
        if j["rows"]:
            row = j["rows"][0]
            for c in GST_EXPECTED_COLS:
                assert c in row

    def test_gstr1_xlsx_content_type(self, admin):
        r = requests.get(f"{API}/reports/gstr1?fmt=xlsx", headers=admin["h"])
        assert r.status_code == 200
        assert r.headers["content-type"].startswith(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )
        assert r.content[:2] == b"PK"  # zip/xlsx magic

    def test_gstr1_denied_for_non_admin(self, store, sales):
        r1 = requests.get(f"{API}/reports/gstr1?fmt=json", headers=store["h"])
        r2 = requests.get(f"{API}/reports/gstr1?fmt=json", headers=sales["h"])
        assert r1.status_code == 403
        assert r2.status_code == 403

    def test_b2b_sales_only_customers_with_gstin(self, admin):
        r = requests.get(f"{API}/reports/b2b-sales?fmt=json", headers=admin["h"])
        assert r.status_code == 200
        for row in r.json()["rows"]:
            assert row["customer_gstin"], f"b2b row missing gstin: {row}"

    def test_b2c_sales_only_no_gstin(self, admin):
        r = requests.get(f"{API}/reports/b2c-sales?fmt=json", headers=admin["h"])
        assert r.status_code == 200
        for row in r.json()["rows"]:
            assert row["customer_gstin"] == "", f"b2c row has gstin: {row}"

    def test_b2b_b2c_denied_for_non_admin(self, sales):
        assert requests.get(f"{API}/reports/b2b-sales?fmt=json", headers=sales["h"]).status_code == 403
        assert requests.get(f"{API}/reports/b2c-sales?fmt=json", headers=sales["h"]).status_code == 403

    def test_hsn_summary_groups_by_hsn(self, admin):
        r = requests.get(f"{API}/reports/hsn-summary?fmt=json", headers=admin["h"])
        assert r.status_code == 200
        j = r.json()
        assert j["cols"] == ["hsn_code", "unit", "gst_percent", "qty", "taxable", "gst", "total"]
        for row in j["rows"]:
            assert "hsn_code" in row and "unit" in row and "gst_percent" in row

    def test_gst_rate_wise_groups_by_rate(self, admin):
        r = requests.get(f"{API}/reports/gst-rate-wise?fmt=json", headers=admin["h"])
        assert r.status_code == 200
        j = r.json()
        assert j["cols"] == ["gst_percent", "qty", "taxable", "gst", "total", "invoice_count"]
        # Rates should be unique
        rates = [row["gst_percent"] for row in j["rows"]]
        assert len(rates) == len(set(rates))

    def test_gst_summary_shape(self, admin):
        r = requests.get(f"{API}/reports/gst-summary", headers=admin["h"])
        assert r.status_code == 200
        j = r.json()
        assert {"sales", "purchases", "net_gst_payable"}.issubset(j.keys())
        for k in ("taxable", "gst", "cgst", "sgst", "igst", "count"):
            assert k in j["sales"], f"missing {k} in sales"
            assert k in j["purchases"], f"missing {k} in purchases"

    def test_gst_summary_denied_for_non_admin(self, store):
        r = requests.get(f"{API}/reports/gst-summary", headers=store["h"])
        assert r.status_code == 403

    def test_day_book_combines_sales_purchases_cash(self, admin):
        r = requests.get(f"{API}/reports/day-book?fmt=json", headers=admin["h"])
        assert r.status_code == 200
        j = r.json()
        assert j["cols"] == ["date", "type", "reference", "party", "debit", "credit", "mode"]
        types = {row["type"] for row in j["rows"]}
        # Expect at least some mix (seeded data has sales + purchases + cash)
        assert types  # not empty
        assert {"debit", "credit", "count"}.issubset(j["totals"].keys())

    def test_day_book_xlsx(self, admin):
        r = requests.get(f"{API}/reports/day-book?fmt=xlsx", headers=admin["h"])
        assert r.status_code == 200
        assert r.headers["content-type"].startswith(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )

    def test_outstanding_customer(self, admin):
        r = requests.get(f"{API}/reports/outstanding?party_type=customer&fmt=json", headers=admin["h"])
        assert r.status_code == 200
        j = r.json()
        assert j["cols"] == ["name", "phone", "gst_number", "total_billed", "total_paid", "outstanding"]
        for row in j["rows"]:
            assert row["outstanding"] > 0  # only non-zero

    def test_outstanding_supplier(self, admin):
        r = requests.get(f"{API}/reports/outstanding?party_type=supplier&fmt=json", headers=admin["h"])
        assert r.status_code == 200
        j = r.json()
        for row in j["rows"]:
            assert row["outstanding"] > 0

    def test_outstanding_denied_for_non_admin(self, sales):
        r = requests.get(f"{API}/reports/outstanding?party_type=customer&fmt=json", headers=sales["h"])
        assert r.status_code == 403

    def test_payment_collection_groups_by_mode(self, admin):
        r = requests.get(f"{API}/reports/payment-collection?fmt=json", headers=admin["h"])
        assert r.status_code == 200
        j = r.json()
        assert j["cols"] == ["payment_mode", "count", "total"]
        modes = [row["payment_mode"] for row in j["rows"]]
        assert len(modes) == len(set(modes))

    def test_payment_collection_xlsx(self, admin):
        r = requests.get(f"{API}/reports/payment-collection?fmt=xlsx", headers=admin["h"])
        assert r.status_code == 200
        assert r.headers["content-type"].startswith(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )

    def test_payment_collection_denied_for_non_admin(self, store):
        r = requests.get(f"{API}/reports/payment-collection?fmt=json", headers=store["h"])
        assert r.status_code == 403


# ====================================================================
# Iteration 5 - Held Bills, Tickets, Marketing, Public Store, Settings
# ====================================================================

# ---------------- Held bills (per-user) ----------------
class TestHeldBills:
    def test_admin_can_hold_and_resume(self, admin):
        payload = {"party_name": "TEST_HELD_Walkin", "items": [{"product_id": "p1", "name": "TEST_item", "qty": 1, "price": 10, "tax_rate": 0}], "note": "hold-test"}
        r = requests.post(f"{API}/held-bills", json=payload, headers=admin["h"])
        assert r.status_code == 200, r.text
        bill = r.json()
        assert "id" in bill
        bid = bill["id"]
        # Listing
        lst = requests.get(f"{API}/held-bills", headers=admin["h"])
        assert lst.status_code == 200
        ids = [b["id"] for b in lst.json()]
        assert bid in ids
        # Delete
        d = requests.delete(f"{API}/held-bills/{bid}", headers=admin["h"])
        assert d.status_code == 200
        l2 = requests.get(f"{API}/held-bills", headers=admin["h"])
        assert bid not in [b["id"] for b in l2.json()]

    def test_held_bills_are_per_user(self, admin, store):
        payload = {"party_name": "TEST_HELD_PERUSER", "items": [{"product_id": "p1", "name": "TEST_item", "qty": 1, "price": 5, "tax_rate": 0}]}
        r = requests.post(f"{API}/held-bills", json=payload, headers=admin["h"])
        assert r.status_code == 200
        bid = r.json()["id"]
        # store should not see admin's held bill
        lst = requests.get(f"{API}/held-bills", headers=store["h"])
        assert lst.status_code == 200
        assert bid not in [b["id"] for b in lst.json()]
        # cleanup
        requests.delete(f"{API}/held-bills/{bid}", headers=admin["h"])

    def test_held_bills_requires_auth(self):
        r = requests.get(f"{API}/held-bills")
        assert r.status_code == 401


# ---------------- Tickets (role-aware) ----------------
class TestTickets:
    @pytest.fixture(scope="class")
    def created_ticket(self, sales):
        payload = {"subject": "TEST_TICKET_subj", "description": "test desc", "priority": "medium", "category": "bug"}
        r = requests.post(f"{API}/tickets", json=payload, headers=sales["h"])
        assert r.status_code == 200, r.text
        t = r.json()
        assert t["subject"] == "TEST_TICKET_subj"
        assert t["status"] == "open"
        assert t["category"] == "bug"
        yield t
        # cleanup as admin
        admin_tok, _ = _login("admin", "Admin@123")
        requests.delete(f"{API}/tickets/{t['id']}", headers={"Authorization": f"Bearer {admin_tok}"})

    def test_sales_sees_only_own(self, sales, created_ticket):
        r = requests.get(f"{API}/tickets", headers=sales["h"])
        assert r.status_code == 200
        rows = r.json()
        assert created_ticket["id"] in [t["id"] for t in rows]
        for t in rows:
            assert t["created_by_id"] == sales["user"]["id"]

    def test_admin_sees_all(self, admin, created_ticket):
        r = requests.get(f"{API}/tickets", headers=admin["h"])
        assert r.status_code == 200
        ids = [t["id"] for t in r.json()]
        assert created_ticket["id"] in ids

    def test_admin_update_status(self, admin, created_ticket):
        r = requests.put(f"{API}/tickets/{created_ticket['id']}/status?status=in_progress", headers=admin["h"])
        assert r.status_code == 200
        # verify
        rows = requests.get(f"{API}/tickets", headers=admin["h"]).json()
        match = [t for t in rows if t["id"] == created_ticket["id"]]
        assert match and match[0]["status"] == "in_progress"

    def test_non_admin_cannot_update_status(self, sales, created_ticket):
        r = requests.put(f"{API}/tickets/{created_ticket['id']}/status?status=closed", headers=sales["h"])
        assert r.status_code == 403

    def test_invalid_status(self, admin, created_ticket):
        r = requests.put(f"{API}/tickets/{created_ticket['id']}/status?status=bogus", headers=admin["h"])
        assert r.status_code == 400

    def test_non_owner_non_admin_cannot_delete(self, store, sales):
        # sales creates a ticket
        payload = {"subject": "TEST_TICKET_del", "description": "x", "priority": "low", "category": "general"}
        r = requests.post(f"{API}/tickets", json=payload, headers=sales["h"])
        assert r.status_code == 200
        tid = r.json()["id"]
        # store tries to delete
        d = requests.delete(f"{API}/tickets/{tid}", headers=store["h"])
        assert d.status_code == 403
        # owner deletes
        d2 = requests.delete(f"{API}/tickets/{tid}", headers=sales["h"])
        assert d2.status_code == 200


# ---------------- Marketing (admin-only) ----------------
class TestMarketing:
    def test_list_campaigns_admin_only(self, store, sales):
        assert requests.get(f"{API}/marketing/campaigns", headers=store["h"]).status_code == 403
        assert requests.get(f"{API}/marketing/campaigns", headers=sales["h"]).status_code == 403

    def test_campaign_crud_and_send(self, admin):
        payload = {"title": "TEST_CAMP_Diwali", "channel": "whatsapp", "message": "hello", "audience": "all"}
        r = requests.post(f"{API}/marketing/campaigns", json=payload, headers=admin["h"])
        assert r.status_code == 200
        c = r.json()
        cid = c["id"]
        assert c["title"] == "TEST_CAMP_Diwali"
        assert c["sent_count"] == 0
        # list
        lst = requests.get(f"{API}/marketing/campaigns", headers=admin["h"])
        assert lst.status_code == 200
        assert cid in [x["id"] for x in lst.json()]
        # send
        s = requests.post(f"{API}/marketing/campaigns/{cid}/send?count=12", headers=admin["h"])
        assert s.status_code == 200
        l2 = requests.get(f"{API}/marketing/campaigns", headers=admin["h"]).json()
        match = [x for x in l2 if x["id"] == cid]
        assert match and match[0]["sent_count"] == 12
        # delete
        d = requests.delete(f"{API}/marketing/campaigns/{cid}", headers=admin["h"])
        assert d.status_code == 200
        l3 = requests.get(f"{API}/marketing/campaigns", headers=admin["h"]).json()
        assert cid not in [x["id"] for x in l3]

    def test_analytics_admin_only(self, store):
        assert requests.get(f"{API}/marketing/analytics", headers=store["h"]).status_code == 403

    def test_analytics_shape(self, admin):
        r = requests.get(f"{API}/marketing/analytics", headers=admin["h"])
        assert r.status_code == 200
        j = r.json()
        for k in ("total_customers", "repeat_count", "new_count", "top_customers", "most_active", "repeat_customers"):
            assert k in j, f"missing {k}"
        assert isinstance(j["total_customers"], int)
        assert isinstance(j["repeat_count"], int)
        assert isinstance(j["new_count"], int)
        assert isinstance(j["top_customers"], list)
        assert isinstance(j["most_active"], list)


# ---------------- Public Online Store ----------------
class TestPublicStore:
    @pytest.fixture(scope="class", autouse=True)
    def _ensure_enabled(self, admin):
        cur = requests.get(f"{API}/settings", headers=admin["h"]).json()
        # snapshot
        orig_enabled = cur.get("online_store_enabled", True)
        orig_slug = cur.get("online_store_slug", "shop")
        # ensure enabled and slug=shop
        cur["online_store_enabled"] = True
        cur["online_store_slug"] = "shop"
        requests.put(f"{API}/settings", json=cur, headers=admin["h"])
        yield
        # restore
        cur2 = requests.get(f"{API}/settings", headers=admin["h"]).json()
        cur2["online_store_enabled"] = orig_enabled
        cur2["online_store_slug"] = orig_slug
        requests.put(f"{API}/settings", json=cur2, headers=admin["h"])

    def test_public_shop_no_auth(self):
        r = requests.get(f"{API}/store/shop")
        assert r.status_code == 200, r.text
        j = r.json()
        assert "settings" in j and "products" in j and "categories" in j
        s = j["settings"]
        # public-safe whitelist: must NOT include private bank/upi/pan fields
        for forbidden in ("bank_account_number", "ifsc_code", "upi_id", "qr_code_url", "pan_number"):
            assert forbidden not in s, f"private field {forbidden} leaked"
        # expected public fields
        for k in ("company_name", "brand_name", "logo_url", "address", "phone", "email", "website",
                  "whatsapp_number", "online_store_tagline", "social_facebook", "social_instagram"):
            assert k in s

    def test_disable_returns_404(self, admin):
        cur = requests.get(f"{API}/settings", headers=admin["h"]).json()
        cur["online_store_enabled"] = False
        requests.put(f"{API}/settings", json=cur, headers=admin["h"])
        r = requests.get(f"{API}/store/shop")
        assert r.status_code == 404
        # re-enable
        cur["online_store_enabled"] = True
        requests.put(f"{API}/settings", json=cur, headers=admin["h"])
        r2 = requests.get(f"{API}/store/shop")
        assert r2.status_code == 200

    def test_wrong_slug_404(self):
        r = requests.get(f"{API}/store/not-a-real-slug-xyz")
        assert r.status_code == 404


# ---------------- Settings - new store fields ----------------
class TestSettingsStoreFields:
    def test_settings_store_fields_roundtrip(self, admin):
        cur = requests.get(f"{API}/settings", headers=admin["h"]).json()
        snapshot = {k: cur.get(k) for k in (
            "online_store_enabled", "online_store_slug", "online_store_tagline",
            "whatsapp_number", "social_facebook", "social_instagram", "social_twitter",
            "invoice_template",
        )}
        cur.update({
            "online_store_enabled": True,
            "online_store_slug": "shop",
            "online_store_tagline": "TEST_tagline",
            "whatsapp_number": "+919999999999",
            "social_facebook": "https://facebook.com/test",
            "social_instagram": "https://instagram.com/test",
            "social_twitter": "https://twitter.com/test",
        })
        r = requests.put(f"{API}/settings", json=cur, headers=admin["h"])
        assert r.status_code == 200
        got = requests.get(f"{API}/settings", headers=admin["h"]).json()
        assert got["online_store_enabled"] is True
        assert got["online_store_slug"] == "shop"
        assert got["online_store_tagline"] == "TEST_tagline"
        assert got["whatsapp_number"] == "+919999999999"
        assert got["social_facebook"] == "https://facebook.com/test"
        assert got["social_instagram"] == "https://instagram.com/test"
        assert got["social_twitter"] == "https://twitter.com/test"
        # restore
        cur.update(snapshot)
        requests.put(f"{API}/settings", json=cur, headers=admin["h"])

    def test_invoice_template_modern_and_marg(self, admin):
        cur = requests.get(f"{API}/settings", headers=admin["h"]).json()
        orig_tpl = cur.get("invoice_template", "tally")
        for tpl in ("modern", "marg", "tally", "simple"):
            cur["invoice_template"] = tpl
            r = requests.put(f"{API}/settings", json=cur, headers=admin["h"])
            assert r.status_code == 200, f"PUT failed for {tpl}: {r.text}"
            got = requests.get(f"{API}/settings", headers=admin["h"]).json()
            assert got["invoice_template"] == tpl
        # restore
        cur["invoice_template"] = orig_tpl
        requests.put(f"{API}/settings", json=cur, headers=admin["h"])

    def test_invoice_template_invalid_rejected(self, admin):
        cur = requests.get(f"{API}/settings", headers=admin["h"]).json()
        cur["invoice_template"] = "bogus_template"
        r = requests.put(f"{API}/settings", json=cur, headers=admin["h"])
        # Should fail Pydantic validation -> 422
        assert r.status_code in (400, 422)
