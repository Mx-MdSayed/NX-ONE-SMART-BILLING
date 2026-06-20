import React, { useEffect, useMemo, useState } from "react";
import api, { errMsg, formatINR } from "@/lib/api";
import { PageHeader } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function Purchases() {
  const [list, setList] = useState([]);
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [open, setOpen] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [items, setItems] = useState([]);
  const [productId, setProductId] = useState("");
  const [paymentMode, setPaymentMode] = useState("cash");
  const [discount, setDiscount] = useState(0);

  const load = async () => {
    const [p, pr, s] = await Promise.all([api.get("/purchases"), api.get("/products"), api.get("/suppliers")]);
    setList(p.data); setProducts(pr.data); setSuppliers(s.data);
  };
  useEffect(() => { load(); }, []);

  const addItem = () => {
    const p = products.find((x) => x.id === productId);
    if (!p) return;
    setItems([...items, { product_id: p.id, name: p.name, qty: 1, price: p.purchase_price, gst_percent: p.gst_percent, discount: 0 }]);
    setProductId("");
  };
  const updItem = (i, k, v) => setItems(items.map((it, idx) => idx === i ? { ...it, [k]: Number(v) || 0 } : it));
  const rmItem = (i) => setItems(items.filter((_, idx) => idx !== i));

  const totals = useMemo(() => {
    let sub = 0, gst = 0;
    items.forEach((i) => {
      const line = i.qty * i.price - i.discount;
      sub += line; gst += line * (i.gst_percent / 100);
    });
    return { subtotal: sub, gst, total: sub + gst - Number(discount || 0) };
  }, [items, discount]);

  const save = async () => {
    if (!supplierId) return toast.error("Choose a supplier");
    if (items.length === 0) return toast.error("Add items");
    try {
      const sup = suppliers.find((s) => s.id === supplierId);
      await api.post("/purchases", {
        party_id: sup.id, party_name: sup.name,
        items, discount: Number(discount), payment_mode: paymentMode,
      });
      toast.success("Purchase recorded");
      setOpen(false); setItems([]); setSupplierId(""); setDiscount(0); load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageHeader title="Purchases" subtitle="Stock in from your suppliers."
        right={<Button data-testid="new-purchase-btn" onClick={() => setOpen(true)} className="bg-indigo-600 hover:bg-indigo-700"><Plus size={16} className="mr-1"/>New Purchase</Button>}
      />

      <div className="glass rounded-2xl overflow-hidden">
        <Table>
          <TableHeader><TableRow className="bg-slate-50/80">
            <TableHead>#</TableHead><TableHead>Date</TableHead><TableHead>Supplier</TableHead>
            <TableHead>Items</TableHead><TableHead>Payment</TableHead><TableHead className="text-right">Total</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {list.map((p) => (
              <TableRow key={p.id} data-testid={`purchase-row-${p.id}`}>
                <TableCell className="font-mono text-xs">{p.number}</TableCell>
                <TableCell className="text-sm">{p.created_at?.slice(0,10)}</TableCell>
                <TableCell>{p.party_name}</TableCell>
                <TableCell className="text-sm">{p.items.length}</TableCell>
                <TableCell className="text-xs uppercase">{p.payment_mode}</TableCell>
                <TableCell className="text-right font-semibold">{formatINR(p.total)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>New purchase</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-slate-500">Supplier</Label>
                <Select value={supplierId} onValueChange={setSupplierId}>
                  <SelectTrigger className="h-10 mt-1"><SelectValue placeholder="Choose supplier"/></SelectTrigger>
                  <SelectContent>
                    {suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-slate-500">Payment</Label>
                <Select value={paymentMode} onValueChange={setPaymentMode}>
                  <SelectTrigger className="h-10 mt-1"><SelectValue/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash</SelectItem><SelectItem value="card">Card</SelectItem>
                    <SelectItem value="upi">UPI</SelectItem><SelectItem value="credit">Credit</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex gap-2">
              <Select value={productId} onValueChange={setProductId}>
                <SelectTrigger className="h-10 flex-1"><SelectValue placeholder="Choose product to add"/></SelectTrigger>
                <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
              <Button onClick={addItem} variant="outline"><Plus size={16}/></Button>
            </div>

            <div className="border rounded-xl overflow-hidden">
              <Table>
                <TableHeader><TableRow className="bg-slate-50">
                  <TableHead>Product</TableHead><TableHead className="w-20">Qty</TableHead>
                  <TableHead className="w-24">Price</TableHead><TableHead className="w-20">GST%</TableHead>
                  <TableHead className="w-20">Disc</TableHead><TableHead></TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {items.map((it, i) => (
                    <TableRow key={i}>
                      <TableCell className="text-sm">{it.name}</TableCell>
                      <TableCell><Input type="number" value={it.qty} onChange={(e) => updItem(i, "qty", e.target.value)} className="h-8"/></TableCell>
                      <TableCell><Input type="number" value={it.price} onChange={(e) => updItem(i, "price", e.target.value)} className="h-8"/></TableCell>
                      <TableCell><Input type="number" value={it.gst_percent} onChange={(e) => updItem(i, "gst_percent", e.target.value)} className="h-8"/></TableCell>
                      <TableCell><Input type="number" value={it.discount} onChange={(e) => updItem(i, "discount", e.target.value)} className="h-8"/></TableCell>
                      <TableCell><Button size="icon" variant="ghost" onClick={() => rmItem(i)} className="text-rose-500"><Trash2 size={14}/></Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex items-center justify-end gap-4">
              <Label>Bill discount</Label>
              <Input type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} className="w-28 h-9"/>
              <div className="text-lg font-semibold ml-4">Total: <span className="text-indigo-700">{formatINR(totals.total)}</span></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-testid="save-purchase-btn" onClick={save} className="bg-indigo-600 hover:bg-indigo-700">Save Purchase</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
