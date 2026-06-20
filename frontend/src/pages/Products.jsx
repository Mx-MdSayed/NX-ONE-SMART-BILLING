import React, { useEffect, useMemo, useState } from "react";
import api, { errMsg, formatINR } from "@/lib/api";
import { PageHeader, EmptyState, Pill } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { Plus, Pencil, Trash2, Search } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";

const empty = {
  name: "", sku: "", barcode: "", category_id: "", brand: "", unit: "pcs",
  purchase_price: 0, selling_price: 0, gst_percent: 0, stock: 0, min_stock: 5, status: true,
};

export default function Products() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [cats, setCats] = useState([]);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(empty);
  const [q, setQ] = useState("");

  const load = async () => {
    const [p, c] = await Promise.all([api.get("/products"), api.get("/categories")]);
    setList(p.data); setCats(c.data);
  };
  useEffect(() => { load(); }, []);

  const filtered = useMemo(() =>
    list.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || p.sku.toLowerCase().includes(q.toLowerCase())),
  [list, q]);

  const save = async () => {
    try {
      const payload = { ...form,
        purchase_price: Number(form.purchase_price),
        selling_price: Number(form.selling_price),
        gst_percent: Number(form.gst_percent),
        stock: Number(form.stock),
        min_stock: Number(form.min_stock),
      };
      if (edit) await api.put(`/products/${edit.id}`, payload);
      else await api.post("/products", payload);
      toast.success("Saved"); setOpen(false); load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const del = async (p) => {
    if (!confirm(`Delete ${p.name}?`)) return;
    try { await api.delete(`/products/${p.id}`); toast.success("Deleted"); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  const canDelete = user.role === "admin";

  return (
    <div>
      <PageHeader title="Products" subtitle="Your complete product catalogue."
        right={<Button data-testid="add-product-btn" onClick={() => { setEdit(null); setForm(empty); setOpen(true); }} className="bg-indigo-600 hover:bg-indigo-700"><Plus size={16} className="mr-1"/>New Product</Button>}
      />

      <div className="glass rounded-2xl p-4 mb-4">
        <div className="relative max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <Input data-testid="products-search" value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search by name or SKU..." className="pl-9 h-10 bg-white/90"/>
        </div>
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
                      {canDelete && <Button size="icon" variant="ghost" onClick={() => del(p)} className="text-rose-600"><Trash2 size={14}/></Button>}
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
    </div>
  );
}
