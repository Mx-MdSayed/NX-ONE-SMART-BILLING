import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api, { errMsg, formatINR } from "@/lib/api";
import { PageHeader, EmptyState, Pill } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Plus, Pencil, Trash2, Search, Settings2, ArrowUpRight, ArrowDownRight, AlertOctagon } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { motion } from "framer-motion";

const emptyProduct = {
  name: "", sku: "", barcode: "", category_id: "", brand: "", unit: "pcs",
  purchase_price: 0, selling_price: 0, gst_percent: 0, stock: 0, min_stock: 5, status: true,
};

export default function Inventory() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "products";

  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [history, setHistory] = useState([]);

  const load = async () => {
    const [p, c, h] = await Promise.all([api.get("/products"), api.get("/categories"), api.get("/stock-history")]);
    setProducts(p.data); setCats(c.data); setHistory(h.data);
  };
  useEffect(() => { load(); }, []);

  return (
    <div>
      <PageHeader title="Inventory" subtitle="Categories, products, stock adjustments — all in one place." />

      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v })}>
        <TabsList className="bg-white/70 backdrop-blur border border-slate-200 p-1 rounded-xl mb-5">
          <TabsTrigger value="categories" data-testid="inv-tab-categories" className="rounded-lg data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500 data-[state=active]:to-violet-600 data-[state=active]:text-white">Categories</TabsTrigger>
          <TabsTrigger value="products" data-testid="inv-tab-products" className="rounded-lg data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500 data-[state=active]:to-violet-600 data-[state=active]:text-white">Products</TabsTrigger>
          <TabsTrigger value="adjust" data-testid="inv-tab-adjust" className="rounded-lg data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500 data-[state=active]:to-violet-600 data-[state=active]:text-white">Stock Adjustment</TabsTrigger>
          <TabsTrigger value="filters" data-testid="inv-tab-filters" className="rounded-lg data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500 data-[state=active]:to-violet-600 data-[state=active]:text-white">Stock & Filters</TabsTrigger>
        </TabsList>

        <TabsContent value="categories"><CategoriesTab cats={cats} reload={load} role={user.role}/></TabsContent>
        <TabsContent value="products"><ProductsTab products={products} cats={cats} reload={load} role={user.role}/></TabsContent>
        <TabsContent value="adjust"><AdjustTab products={products} history={history} reload={load}/></TabsContent>
        <TabsContent value="filters"><FiltersTab products={products} cats={cats}/></TabsContent>
      </Tabs>
    </div>
  );
}

/* -------------------- Categories Tab -------------------- */
function CategoriesTab({ cats, reload, role }) {
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [name, setName] = useState("");

  const save = async () => {
    try {
      if (edit) await api.put(`/categories/${edit.id}`, { name });
      else await api.post("/categories", { name });
      toast.success("Saved");
      setOpen(false); setName(""); setEdit(null);
      reload();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const del = async (c) => {
    if (!confirm(`Delete ${c.name}?`)) return;
    try { await api.delete(`/categories/${c.id}`); toast.success("Deleted"); reload(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <>
      <div className="flex justify-end mb-3">
        <Button data-testid="add-category-btn" onClick={() => { setEdit(null); setName(""); setOpen(true); }} className="bg-gradient-to-r from-indigo-500 to-violet-600 hover:opacity-90 shadow-md"><Plus size={16} className="mr-1"/>New Category</Button>
      </div>
      <div className="glass rounded-2xl overflow-hidden">
        {cats.length === 0 ? <EmptyState title="No categories yet" /> : (
          <Table>
            <TableHeader><TableRow className="bg-slate-50/80">
              <TableHead>Name</TableHead><TableHead className="w-32">Created</TableHead><TableHead className="w-28 text-right">Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {cats.map((c) => (
                <TableRow key={c.id} data-testid={`category-row-${c.id}`}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-xs text-slate-500">{c.created_at?.slice(0,10)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => { setEdit(c); setName(c.name); setOpen(true); }}><Pencil size={14}/></Button>
                    {role === "admin" && <Button size="icon" variant="ghost" onClick={() => del(c)} className="text-rose-600"><Trash2 size={14}/></Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit ? "Edit" : "New"} category</DialogTitle></DialogHeader>
          <Label>Name</Label>
          <Input data-testid="category-name-input" value={name} onChange={(e) => setName(e.target.value)} className="h-11" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-testid="save-category-btn" onClick={save} className="bg-indigo-600 hover:bg-indigo-700">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* -------------------- Products Tab -------------------- */
function ProductsTab({ products, cats, reload, role }) {
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(emptyProduct);
  const [q, setQ] = useState("");

  const filtered = useMemo(() =>
    products.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || p.sku.toLowerCase().includes(q.toLowerCase())),
  [products, q]);

  const save = async () => {
    try {
      const payload = { ...form,
        purchase_price: Number(form.purchase_price), selling_price: Number(form.selling_price),
        gst_percent: Number(form.gst_percent), stock: Number(form.stock), min_stock: Number(form.min_stock),
      };
      if (edit) await api.put(`/products/${edit.id}`, payload);
      else await api.post("/products", payload);
      toast.success("Saved"); setOpen(false); reload();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const del = async (p) => {
    if (!confirm(`Delete ${p.name}?`)) return;
    try { await api.delete(`/products/${p.id}`); toast.success("Deleted"); reload(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <>
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <Input data-testid="products-search" value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search by name or SKU..." className="pl-9 h-10 bg-white/90"/>
        </div>
        <Button data-testid="add-product-btn" onClick={() => { setEdit(null); setForm(emptyProduct); setOpen(true); }} className="bg-gradient-to-r from-indigo-500 to-violet-600 hover:opacity-90 shadow-md"><Plus size={16} className="mr-1"/>New Product</Button>
      </div>

      <div className="glass rounded-2xl overflow-hidden">
        {filtered.length === 0 ? <EmptyState title="No products found" /> : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow className="bg-slate-50/80">
                <TableHead>Product</TableHead><TableHead>SKU</TableHead><TableHead>Category</TableHead>
                <TableHead className="text-right">Purchase</TableHead><TableHead className="text-right">Sell</TableHead>
                <TableHead className="text-right">GST</TableHead><TableHead className="text-right">Stock</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {filtered.map((p) => {
                  const cat = cats.find((c) => c.id === p.category_id)?.name || "—";
                  const low = p.stock <= p.min_stock;
                  return (
                    <TableRow key={p.id} data-testid={`product-row-${p.id}`}>
                      <TableCell>
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-xs text-slate-500">{p.brand}</div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                      <TableCell><span className="text-xs text-slate-600">{cat}</span></TableCell>
                      <TableCell className="text-right">{formatINR(p.purchase_price)}</TableCell>
                      <TableCell className="text-right font-semibold text-indigo-700">{formatINR(p.selling_price)}</TableCell>
                      <TableCell className="text-right text-xs">{p.gst_percent}%</TableCell>
                      <TableCell className="text-right">
                        <Pill tone={p.stock <= 0 ? "rose" : low ? "amber" : "emerald"}>{p.stock} {p.unit}</Pill>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="icon" variant="ghost" onClick={() => { setEdit(p); setForm({ ...p }); setOpen(true); }}><Pencil size={14}/></Button>
                        {role === "admin" && <Button size="icon" variant="ghost" onClick={() => del(p)} className="text-rose-600"><Trash2 size={14}/></Button>}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{edit ? "Edit" : "New"} product</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            {[
              ["Name","name","text",2],["SKU (auto if blank)","sku","text",1],["Barcode","barcode","text",1],
              ["Brand","brand","text",1],["Unit","unit","text",1],
              ["Purchase Price","purchase_price","number",1],["Selling Price","selling_price","number",1],
              ["GST %","gst_percent","number",1],["Opening Stock","stock","number",1],["Min Stock","min_stock","number",1],
            ].map(([lab, key, type, span]) => (
              <div key={key} className={span === 2 ? "col-span-2" : ""}>
                <Label className="text-xs text-slate-500">{lab}</Label>
                <Input data-testid={`product-${key}`} type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="h-10 mt-1"/>
              </div>
            ))}
            <div className="col-span-2">
              <Label className="text-xs text-slate-500">Category</Label>
              <Select value={form.category_id || ""} onValueChange={(v) => setForm({ ...form, category_id: v })}>
                <SelectTrigger className="h-10 mt-1"><SelectValue placeholder="Choose category"/></SelectTrigger>
                <SelectContent>
                  {cats.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-testid="save-product-btn" onClick={save} className="bg-indigo-600 hover:bg-indigo-700">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* -------------------- Adjustment Tab -------------------- */
function AdjustTab({ products, history, reload }) {
  const [pid, setPid] = useState("");
  const [mode, setMode] = useState("in"); // in | out | correction | damage
  const [qty, setQty] = useState(0);
  const [reason, setReason] = useState("");

  const apply = async () => {
    if (!pid) return toast.error("Choose a product");
    const sign = mode === "in" ? 1 : -1;
    const change = mode === "correction" ? Number(qty) : Math.abs(Number(qty)) * sign;
    const reasonText = reason || ({ in: "Stock In", out: "Stock Out", correction: "Stock Correction", damage: "Damage Entry" }[mode]);
    try {
      await api.post(`/products/${pid}/adjust`, { product_id: pid, qty_change: change, reason: `${reasonText}${reason && reason !== reasonText ? ` - ${reason}` : ""}` });
      toast.success("Stock adjusted");
      setQty(0); setReason(""); reload();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const modeMeta = {
    in: { label: "Stock In (+)", color: "from-emerald-500 to-teal-600", Icon: ArrowUpRight },
    out: { label: "Stock Out (-)", color: "from-rose-500 to-red-600", Icon: ArrowDownRight },
    correction: { label: "Correction", color: "from-amber-500 to-orange-500", Icon: Settings2 },
    damage: { label: "Damage", color: "from-fuchsia-500 to-pink-600", Icon: AlertOctagon },
  };

  return (
    <>
      <div className="glass rounded-2xl p-5 mb-5">
        <h3 className="text-base font-semibold mb-3">Adjust stock</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
          {Object.entries(modeMeta).map(([k, m]) => {
            const Icon = m.Icon;
            const active = mode === k;
            return (
              <button
                key={k}
                data-testid={`adjust-mode-${k}`}
                onClick={() => setMode(k)}
                className={`relative rounded-xl p-3 text-left border transition-all overflow-hidden ${active ? "border-indigo-300 shadow-md scale-[1.02]" : "border-slate-200 hover:border-slate-300 bg-white/70"}`}
              >
                {active && <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${m.color}`}/>}
                <div className={`w-8 h-8 rounded-lg mb-2 flex items-center justify-center text-white bg-gradient-to-br ${m.color}`}><Icon size={15}/></div>
                <div className="text-sm font-medium">{m.label}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-1">
            <Label className="text-xs text-slate-500">Product</Label>
            <Select value={pid} onValueChange={setPid}>
              <SelectTrigger data-testid="adjust-product-select" className="h-10 mt-1"><SelectValue placeholder="Choose product"/></SelectTrigger>
              <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} ({p.stock} {p.unit})</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-slate-500">{mode === "correction" ? "Set delta (±)" : "Quantity"}</Label>
            <Input data-testid="adjust-qty" type="number" value={qty} onChange={(e) => setQty(e.target.value)} className="h-10 mt-1"/>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Reason (optional)</Label>
            <Input data-testid="adjust-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. expired, damaged, recount..." className="h-10 mt-1"/>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <Button data-testid="adjust-apply-btn" onClick={apply} className={`bg-gradient-to-r ${modeMeta[mode].color} shadow-md hover:opacity-90 text-white`}>
            Apply Adjustment
          </Button>
        </div>
      </div>

      <h3 className="text-base font-semibold mb-3">Adjustment history</h3>
      <div className="glass rounded-2xl overflow-hidden">
        {history.length === 0 ? <EmptyState title="No adjustments yet" /> : (
          <Table>
            <TableHeader><TableRow className="bg-slate-50/80">
              <TableHead>Date</TableHead><TableHead>Product</TableHead>
              <TableHead className="text-right">Change</TableHead><TableHead>Reason</TableHead><TableHead>User</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {history.map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="text-xs">{h.created_at?.slice(0,16).replace("T"," ")}</TableCell>
                  <TableCell>{h.product_name}</TableCell>
                  <TableCell className={`text-right font-semibold ${h.qty_change > 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {h.qty_change > 0 ? "+" : ""}{h.qty_change}
                  </TableCell>
                  <TableCell className="text-sm">{h.reason}</TableCell>
                  <TableCell className="text-xs text-slate-500">{h.user}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </>
  );
}

/* -------------------- Stock & Filters Tab -------------------- */
function FiltersTab({ products, cats }) {
  const [filt, setFilt] = useState({
    category_id: "all", brand: "", stock_status: "all",
    price_min: "", price_max: "", newly_added: false,
  });

  const brands = useMemo(() => Array.from(new Set(products.map((p) => p.brand).filter(Boolean))), [products]);

  const filtered = useMemo(() => {
    const now = Date.now();
    return products.filter((p) => {
      if (filt.category_id !== "all" && p.category_id !== filt.category_id) return false;
      if (filt.brand && p.brand !== filt.brand) return false;
      if (filt.stock_status === "low" && !(p.stock > 0 && p.stock <= p.min_stock)) return false;
      if (filt.stock_status === "out" && p.stock > 0) return false;
      if (filt.stock_status === "ok" && p.stock <= p.min_stock) return false;
      const mn = filt.price_min !== "" ? Number(filt.price_min) : null;
      const mx = filt.price_max !== "" ? Number(filt.price_max) : null;
      if (mn !== null && p.selling_price < mn) return false;
      if (mx !== null && p.selling_price > mx) return false;
      if (filt.newly_added) {
        const d = new Date(p.created_at).getTime();
        if ((now - d) > 7 * 86400000) return false;
      }
      return true;
    });
  }, [products, filt]);

  return (
    <>
      <div className="glass rounded-2xl p-4 mb-4">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <div>
            <Label className="text-xs text-slate-500">Category</Label>
            <Select value={filt.category_id} onValueChange={(v) => setFilt({ ...filt, category_id: v })}>
              <SelectTrigger data-testid="filter-category" className="h-9 mt-1"><SelectValue/></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {cats.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Brand</Label>
            <Select value={filt.brand || "all"} onValueChange={(v) => setFilt({ ...filt, brand: v === "all" ? "" : v })}>
              <SelectTrigger className="h-9 mt-1"><SelectValue/></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All brands</SelectItem>
                {brands.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Stock status</Label>
            <Select value={filt.stock_status} onValueChange={(v) => setFilt({ ...filt, stock_status: v })}>
              <SelectTrigger data-testid="filter-stock-status" className="h-9 mt-1"><SelectValue/></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="ok">In Stock</SelectItem>
                <SelectItem value="low">Low Stock</SelectItem>
                <SelectItem value="out">Out of Stock</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Price (₹) min</Label>
            <Input data-testid="filter-pmin" type="number" value={filt.price_min} onChange={(e) => setFilt({ ...filt, price_min: e.target.value })} className="h-9 mt-1" placeholder="0"/>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Price (₹) max</Label>
            <Input data-testid="filter-pmax" type="number" value={filt.price_max} onChange={(e) => setFilt({ ...filt, price_max: e.target.value })} className="h-9 mt-1" placeholder="∞"/>
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm select-none cursor-pointer">
              <input data-testid="filter-newly" type="checkbox" checked={filt.newly_added} onChange={(e) => setFilt({ ...filt, newly_added: e.target.checked })} className="rounded accent-indigo-600"/>
              Newly added (7d)
            </label>
          </div>
        </div>
        <div className="mt-3 text-xs text-slate-500">{filtered.length} of {products.length} products match</div>
      </div>

      <div className="glass rounded-2xl overflow-hidden">
        {filtered.length === 0 ? <EmptyState title="No matches" subtitle="Try widening the filters." /> : (
          <Table>
            <TableHeader><TableRow className="bg-slate-50/80">
              <TableHead>Product</TableHead><TableHead>Brand</TableHead><TableHead>Category</TableHead>
              <TableHead className="text-right">Price</TableHead><TableHead className="text-right">Stock</TableHead><TableHead className="text-right">Value</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {filtered.map((p) => {
                const status = p.stock <= 0 ? "rose" : p.stock <= p.min_stock ? "amber" : "emerald";
                const catName = cats.find((c) => c.id === p.category_id)?.name || "—";
                return (
                  <motion.tr
                    key={p.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="border-b last:border-0 hover:bg-slate-50/60"
                  >
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-sm text-slate-600">{p.brand || "—"}</TableCell>
                    <TableCell className="text-sm text-slate-600">{catName}</TableCell>
                    <TableCell className="text-right text-indigo-700 font-semibold">{formatINR(p.selling_price)}</TableCell>
                    <TableCell className="text-right"><Pill tone={status}>{p.stock} {p.unit}</Pill></TableCell>
                    <TableCell className="text-right">{formatINR(p.stock * p.purchase_price)}</TableCell>
                  </motion.tr>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </>
  );
}
