import React, { useEffect, useMemo, useState } from "react";
import api, { API, formatINR } from "@/lib/api";
import { PageHeader, Pill, EmptyState } from "@/components/Shared";
import DateRangePicker from "@/components/DateRangePicker";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { Download, FileText, FileSpreadsheet, Printer, TrendingUp } from "lucide-react";

const REPORTS = [
  { key: "sales", title: "Sales Report", desc: "Invoices with totals, GST & customer type.", group: "core" },
  { key: "purchases", title: "Purchase Report", desc: "Stock-in transactions from suppliers.", group: "core" },
  { key: "inventory", title: "Inventory Report", desc: "Current stock & value of all SKUs.", group: "core" },
  { key: "gstr1", title: "GSTR-1 / Sales Register", desc: "Sales with full GST breakup.", group: "ca", gstCols: true },
  { key: "b2b-sales", title: "B2B Sales", desc: "GSTIN-holding customers only.", group: "ca", gstCols: true },
  { key: "b2c-sales", title: "B2C Sales", desc: "Non-GST customers.", group: "ca", gstCols: true },
  { key: "hsn-summary", title: "HSN/SAC Summary", desc: "Sales grouped by HSN.", group: "ca" },
  { key: "gst-rate-wise", title: "GST Rate Wise", desc: "Sales grouped by GST %.", group: "ca" },
  { key: "day-book", title: "Day Book", desc: "Sales, purchases & cash entries.", group: "ca" },
  { key: "payment-collection", title: "Payment Collection", desc: "Sales by mode of payment.", group: "ca" },
  { key: "outstanding-customer", title: "Customer Outstanding", desc: "Credit balances by customer.", group: "ca" },
  { key: "outstanding-supplier", title: "Supplier Outstanding", desc: "Pending payables to suppliers.", group: "ca" },
];

export default function Reports() {
  const [section, setSection] = useState("core"); // core | ca
  const [tab, setTab] = useState("sales");
  const [range, setRange] = useState({ from: "", to: "" });
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [users, setUsers] = useState([]);
  const [pl, setPl] = useState(null);
  const [gstSummary, setGstSummary] = useState(null);

  const [filters, setFilters] = useState({
    customer_id: "all", supplier_id: "all", user: "all",
    payment_mode: "all", category_id: "all", product_id: "all",
    stock_status: "all",
  });
  const [data, setData] = useState({ rows: [], cols: [], totals: {} });

  useEffect(() => {
    api.get("/customers").then((r) => setCustomers(r.data));
    api.get("/suppliers").then((r) => setSuppliers(r.data));
    api.get("/products").then((r) => setProducts(r.data));
    api.get("/categories").then((r) => setCats(r.data));
    api.get("/users").then((r) => setUsers(r.data)).catch(() => {});
  }, []);

  const currentReport = REPORTS.find((r) => r.key === tab) || REPORTS[0];
  const visibleReports = REPORTS.filter((r) => r.group === section);

  // when switching section, switch tab to the first in that section
  useEffect(() => {
    if (!visibleReports.find((r) => r.key === tab)) setTab(visibleReports[0]?.key || "sales");
  }, [section]); // eslint-disable-line

  const params = useMemo(() => {
    const p = { fmt: "json" };
    if (range.from) p.from = range.from;
    if (range.to) p.to = range.to;
    if (tab === "sales") {
      if (filters.customer_id !== "all") p.customer_id = filters.customer_id;
      if (filters.user !== "all") p.user = filters.user;
    }
    if (tab === "purchases" && filters.supplier_id !== "all") p.supplier_id = filters.supplier_id;
    if (tab === "sales" || tab === "purchases") {
      if (filters.payment_mode !== "all") p.payment_mode = filters.payment_mode;
      if (filters.product_id !== "all") p.product_id = filters.product_id;
      if (filters.category_id !== "all") p.category_id = filters.category_id;
    }
    if (tab === "inventory") {
      if (filters.category_id !== "all") p.category_id = filters.category_id;
      if (filters.stock_status !== "all") p.stock_status = filters.stock_status;
    }
    return p;
  }, [range, filters, tab]);

  const apiPath = (k) => {
    if (k === "outstanding-customer") return "/reports/outstanding";
    if (k === "outstanding-supplier") return "/reports/outstanding";
    return `/reports/${k}`;
  };
  const apiParams = (k, base) => {
    if (k === "outstanding-customer") return { ...base, party_type: "customer" };
    if (k === "outstanding-supplier") return { ...base, party_type: "supplier" };
    return base;
  };

  useEffect(() => {
    api.get(apiPath(tab), { params: apiParams(tab, params) }).then((r) => setData(r.data)).catch(() => setData({ rows: [], cols: [], totals: {} }));
    if (tab === "sales") {
      const plParams = {};
      if (range.from) plParams.from = range.from;
      if (range.to) plParams.to = range.to;
      api.get("/reports/profit-loss", { params: plParams }).then((r) => setPl(r.data)).catch(() => setPl(null));
    }
    if (section === "ca") {
      const sp = {};
      if (range.from) sp.from = range.from;
      if (range.to) sp.to = range.to;
      api.get("/reports/gst-summary", { params: sp }).then((r) => setGstSummary(r.data)).catch(() => setGstSummary(null));
    }
  }, [tab, params, range.from, range.to, section]);

  const download = (fmt) => {
    const finalParams = apiParams(tab, params);
    const sp = new URLSearchParams();
    Object.entries(finalParams).forEach(([k, v]) => sp.set(k, v));
    sp.set("fmt", fmt);
    const token = localStorage.getItem("token");
    fetch(`${API}${apiPath(tab)}?${sp.toString()}`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.blob())
      .then((b) => {
        const url = URL.createObjectURL(b);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${tab}.${fmt === "xlsx" ? "xlsx" : "csv"}`;
        a.click();
        URL.revokeObjectURL(url);
      });
  };

  const printPdf = () => {
    window.print();
  };

  const setF = (k, v) => setFilters({ ...filters, [k]: v });

  return (
    <div>
      <div className="no-print">
        <PageHeader title="Reports" subtitle="Filter, analyse, export — your business at a glance."
          right={<DateRangePicker value={range} onChange={setRange} testId="report-range" />}
        />

        {/* Section toggle */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-white/80 p-1 mb-4">
          <button
            data-testid="reports-section-core"
            onClick={() => setSection("core")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${section === "core" ? "bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-md" : "text-slate-600"}`}
          >Core Reports</button>
          <button
            data-testid="reports-section-ca"
            onClick={() => setSection("ca")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${section === "ca" ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md" : "text-slate-600"}`}
          >Accounts &amp; CA Reports</button>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="bg-white/70 backdrop-blur border border-slate-200 p-1 rounded-xl mb-4 flex-wrap h-auto">
            {visibleReports.map((r) => (
              <TabsTrigger key={r.key} value={r.key} data-testid={`report-tab-${r.key}`}
                className={`rounded-lg data-[state=active]:text-white ${section === "ca" ? "data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-teal-600" : "data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500 data-[state=active]:to-violet-600"}`}>
                {r.title}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* Filters - only for filter-friendly reports */}
          {(tab === "sales" || tab === "purchases" || tab === "inventory") && (
            <div className="glass rounded-2xl p-4 mb-4">
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {tab === "sales" && (
                  <>
                    <FilterSelect label="Customer" value={filters.customer_id} onChange={(v) => setF("customer_id", v)} all="All customers" options={customers.map((c) => ({ value: c.id, label: c.name }))} testid="rf-customer"/>
                    <FilterSelect label="User" value={filters.user} onChange={(v) => setF("user", v)} all="All users" options={users.map((u) => ({ value: u.name, label: u.name }))} testid="rf-user"/>
                  </>
                )}
                {tab === "purchases" && (
                  <FilterSelect label="Supplier" value={filters.supplier_id} onChange={(v) => setF("supplier_id", v)} all="All suppliers" options={suppliers.map((s) => ({ value: s.id, label: s.name }))} testid="rf-supplier"/>
                )}
                {tab !== "inventory" && (
                  <>
                    <FilterSelect label="Payment" value={filters.payment_mode} onChange={(v) => setF("payment_mode", v)} all="All payments" options={["cash","card","upi","credit"].map((p) => ({ value: p, label: p.toUpperCase() }))} testid="rf-payment"/>
                    <FilterSelect label="Category" value={filters.category_id} onChange={(v) => setF("category_id", v)} all="All categories" options={cats.map((c) => ({ value: c.id, label: c.name }))} testid="rf-category"/>
                    <FilterSelect label="Product" value={filters.product_id} onChange={(v) => setF("product_id", v)} all="All products" options={products.map((p) => ({ value: p.id, label: p.name }))} testid="rf-product"/>
                  </>
                )}
                {tab === "inventory" && (
                  <>
                    <FilterSelect label="Category" value={filters.category_id} onChange={(v) => setF("category_id", v)} all="All categories" options={cats.map((c) => ({ value: c.id, label: c.name }))} testid="rf-category"/>
                    <FilterSelect label="Stock Status" value={filters.stock_status} onChange={(v) => setF("stock_status", v)} all="All" options={[{ value: "ok", label: "In stock" }, { value: "low", label: "Low" }, { value: "out", label: "Out" }]} testid="rf-stock-status"/>
                  </>
                )}
              </div>
            </div>
          )}

          {section === "ca" && (
            gstSummary ? (
              <div className="glass rounded-2xl p-5 mb-5 bg-gradient-to-br from-emerald-50/30 to-teal-50/20">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white"><TrendingUp size={14}/></div>
                  <h2 className="text-base font-semibold">GST snapshot</h2>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                  <div><div className="text-xs uppercase tracking-wider text-slate-500">Sales Taxable</div><div className="text-xl font-semibold mt-1 text-slate-900">{formatINR(gstSummary.sales.taxable)}</div><div className="text-[10px] text-slate-500">{gstSummary.sales.count} invoices</div></div>
                  <div><div className="text-xs uppercase tracking-wider text-slate-500">Output GST</div><div className="text-xl font-semibold mt-1 text-emerald-700">{formatINR(gstSummary.sales.gst)}</div><div className="text-[10px] text-slate-500">CGST {formatINR(gstSummary.sales.cgst)} · SGST {formatINR(gstSummary.sales.sgst)}</div></div>
                  <div><div className="text-xs uppercase tracking-wider text-slate-500">Purchase Taxable</div><div className="text-xl font-semibold mt-1 text-slate-900">{formatINR(gstSummary.purchases.taxable)}</div><div className="text-[10px] text-slate-500">{gstSummary.purchases.count} invoices</div></div>
                  <div><div className="text-xs uppercase tracking-wider text-slate-500">Input GST</div><div className="text-xl font-semibold mt-1 text-sky-700">{formatINR(gstSummary.purchases.gst)}</div></div>
                  <div><div className="text-xs uppercase tracking-wider text-slate-500">Net GST Payable</div><div className={`text-xl font-semibold mt-1 ${gstSummary.net_gst_payable >= 0 ? "text-rose-700" : "text-emerald-700"}`}>{formatINR(gstSummary.net_gst_payable)}</div></div>
                </div>
              </div>
            ) : (
              <div className="glass rounded-2xl p-5 mb-5">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  {[...Array(5)].map((_, i) => (
                    <div key={i}>
                      <div className="h-3 w-20 bg-slate-200 rounded animate-pulse mb-2"/>
                      <div className="h-6 w-24 bg-slate-200 rounded animate-pulse"/>
                    </div>
                  ))}
                </div>
              </div>
            )
          )}

          {pl && tab === "sales" && (
            <div className="glass rounded-2xl p-5 mb-5 bg-gradient-to-br from-indigo-50/30 to-violet-50/20">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white"><TrendingUp size={14}/></div>
                <h2 className="text-base font-semibold">Profit &amp; Loss snapshot</h2>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                {[
                  ["Revenue", pl.revenue, "text-slate-900"],
                  ["COGS", pl.cogs, "text-slate-600"],
                  ["Gross Profit", pl.gross_profit, "text-emerald-600"],
                  ["Expenses", pl.expenses, "text-rose-600"],
                  ["Net Profit", pl.net_profit, "text-indigo-700"],
                ].map(([l, v, c]) => (
                  <div key={l}>
                    <div className="text-xs uppercase tracking-wider text-slate-500">{l}</div>
                    <div className={`text-xl font-semibold mt-1 ${c}`}>{formatINR(v)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="text-sm text-slate-600">
              {data.totals?.count ?? 0} rows
              {data.totals?.total !== undefined && (
                <span className="ml-3 font-semibold text-indigo-700">Total: {formatINR(data.totals.total)}</span>
              )}
              {data.totals?.taxable !== undefined && (
                <span className="ml-3 font-semibold text-emerald-700">Taxable: {formatINR(data.totals.taxable)}</span>
              )}
              {data.totals?.gst !== undefined && (
                <span className="ml-3 font-semibold text-violet-700">GST: {formatINR(data.totals.gst)}</span>
              )}
              {data.totals?.value !== undefined && (
                <span className="ml-3 font-semibold text-indigo-700">Value: {formatINR(data.totals.value)}</span>
              )}
              {data.totals?.debit !== undefined && (
                <span className="ml-3 text-rose-700">Debit: {formatINR(data.totals.debit)}</span>
              )}
              {data.totals?.credit !== undefined && (
                <span className="ml-3 text-emerald-700">Credit: {formatINR(data.totals.credit)}</span>
              )}
            </div>
            <div className="flex gap-2">
              <Button data-testid="export-csv-btn" variant="outline" onClick={() => download("csv")} className="bg-white"><FileText size={14} className="mr-1"/>CSV</Button>
              <Button data-testid="export-xlsx-btn" variant="outline" onClick={() => download("xlsx")} className="bg-white"><FileSpreadsheet size={14} className="mr-1"/>Excel</Button>
              <Button data-testid="export-pdf-btn" onClick={printPdf} className="bg-gradient-to-r from-indigo-500 to-violet-600 hover:opacity-90"><Printer size={14} className="mr-1"/>PDF / Print</Button>
            </div>
          </div>

          {REPORTS.map((r) => (
            <TabsContent key={r.key} value={r.key}>
              <ReportTable rows={data.rows} cols={data.cols}/>
            </TabsContent>
          ))}
        </Tabs>
      </div>

      {/* Print-only block */}
      <div className="hidden print:block">
        <h1 className="text-2xl font-bold mb-1">{REPORTS.find((r) => r.key === tab)?.title}</h1>
        <div className="text-xs text-slate-600 mb-4">
          {range.from || "—"} to {range.to || "—"} · Generated {new Date().toLocaleString()}
        </div>
        <ReportTable rows={data.rows} cols={data.cols}/>
      </div>
    </div>
  );
}

const FilterSelect = ({ label, value, onChange, all, options, testid }) => (
  <div>
    <Label className="text-xs text-slate-500">{label}</Label>
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger data-testid={testid} className="h-9 mt-1 bg-white/90"><SelectValue/></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{all}</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>
);

const ReportTable = ({ rows, cols }) => {
  if (!rows || rows.length === 0) return <div className="glass rounded-2xl"><EmptyState title="No data" subtitle="Try a wider date range or different filters." /></div>;
  const moneyCols = ["subtotal","gst","discount","total","value","purchase_price","selling_price","taxable","taxable_value","cgst","sgst","igst","total_gst","invoice_total","debit","credit","outstanding","total_billed","total_paid"];
  const numCols = [...moneyCols, "stock","min_stock","qty","gst_percent","invoice_count","count"];
  return (
    <div className="glass rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80">
              {cols.map((c) => <TableHead key={c} className={numCols.includes(c) ? "text-right" : ""}>{c.replace(/_/g, " ")}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={i}>
                {cols.map((c) => {
                  const v = r[c];
                  const isMoney = moneyCols.includes(c);
                  const isNum = numCols.includes(c);
                  return (
                    <TableCell key={c} className={isNum ? "text-right" : ""}>
                      {c === "customer_type" || c === "payment" || c === "payment_mode" || c === "payment_status" ?
                        <Pill tone={v === "credit" || v === "Pending" ? "amber" : "slate"}>{String(v ?? "").toUpperCase()}</Pill> :
                       isMoney ? formatINR(v) :
                       (v ?? "—")}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};
