import React, { useEffect, useMemo, useState } from "react";
import api, { errMsg, formatINR } from "@/lib/api";
import { PageHeader } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { toast } from "sonner";
import { Plus, Trash2, ScanLine, Search, Banknote, CreditCard, Smartphone, Printer } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function POS() {
  const nav = useNavigate();
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [cart, setCart] = useState([]);
  const [q, setQ] = useState("");
  const [partyId, setPartyId] = useState("walk-in");
  const [paymentMode, setPaymentMode] = useState("cash");
  const [discount, setDiscount] = useState(0);

  useEffect(() => {
    api.get("/products").then((r) => setProducts(r.data.filter((p) => p.status !== false)));
    api.get("/customers").then((r) => setCustomers(r.data));
  }, []);

  const filtered = useMemo(() => {
    if (!q) return products.slice(0, 12);
    const s = q.toLowerCase();
    return products.filter((p) => p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s) || p.barcode === q).slice(0, 24);
  }, [products, q]);

  const add = (p) => {
    setCart((c) => {
      const existing = c.find((i) => i.product_id === p.id);
      if (existing) return c.map((i) => i.product_id === p.id ? { ...i, qty: i.qty + 1 } : i);
      return [...c, { product_id: p.id, name: p.name, qty: 1, price: p.selling_price, gst_percent: p.gst_percent, discount: 0, stock: p.stock }];
    });
  };
  const update = (idx, field, val) => setCart((c) => c.map((i, k) => k === idx ? { ...i, [field]: Number(val) || 0 } : i));
  const remove = (idx) => setCart((c) => c.filter((_, k) => k !== idx));

  const totals = useMemo(() => {
    let sub = 0, gst = 0;
    cart.forEach((i) => {
      const line = i.qty * i.price - i.discount;
      sub += line;
      gst += line * (i.gst_percent / 100);
    });
    return { subtotal: sub, gst, total: sub + gst - Number(discount || 0) };
  }, [cart, discount]);

  const checkout = async (printAfter = false) => {
    if (cart.length === 0) return toast.error("Cart is empty");
    try {
      const party = customers.find((c) => c.id === partyId);
      const { data } = await api.post("/sales", {
        party_id: party ? party.id : null,
        party_name: party ? party.name : "Walk-in",
        items: cart.map((i) => ({ product_id: i.product_id, name: i.name, qty: i.qty, price: i.price, gst_percent: i.gst_percent, discount: i.discount })),
        discount: Number(discount) || 0,
        payment_mode: paymentMode,
      });
      toast.success(`Bill ${data.number} saved`);
      setCart([]); setDiscount(0);
      if (printAfter) nav(`/invoice/${data.id}`);
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="POS Billing" subtitle="Fast checkout. Press product to add, edit qty inline." />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Products */}
        <div className="lg:col-span-3 space-y-4">
          <div className="glass rounded-2xl p-4">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
              <Input
                data-testid="pos-search"
                value={q} onChange={(e) => setQ(e.target.value)}
                placeholder="Search product by name, SKU or scan barcode..."
                className="pl-10 h-12 text-base bg-white"
                autoFocus
              />
              <ScanLine size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"/>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filtered.map((p) => (
              <button key={p.id} data-testid={`pos-product-${p.id}`}
                onClick={() => add(p)}
                className="glass rounded-xl p-4 text-left hover:scale-[1.02] hover:bg-white/90 transition-all">
                <div className="text-sm font-semibold text-slate-900 line-clamp-2">{p.name}</div>
                <div className="text-xs text-slate-500 mt-1 font-mono">{p.sku}</div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-indigo-700 font-semibold">{formatINR(p.selling_price)}</span>
                  <span className={`text-xs ${p.stock <= 0 ? "text-rose-600" : "text-slate-500"}`}>{p.stock} {p.unit}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Cart */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[78vh] sticky top-4">
            <div className="p-4 border-b border-slate-100">
              <Label className="text-xs uppercase tracking-wider text-slate-500">Customer</Label>
              <Select value={partyId} onValueChange={setPartyId}>
                <SelectTrigger data-testid="pos-customer-select" className="h-10 mt-1"><SelectValue/></SelectTrigger>
                <SelectContent>
                  <SelectItem value="walk-in">Walk-in</SelectItem>
                  {customers.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {cart.length === 0 ? (
                <div className="text-center py-12 text-sm text-slate-400">Cart is empty. Tap a product to add.</div>
              ) : cart.map((i, idx) => (
                <div key={idx} className="border border-slate-100 rounded-xl p-3" data-testid={`cart-item-${idx}`}>
                  <div className="flex justify-between items-start">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{i.name}</div>
                      <div className="text-xs text-slate-500">{formatINR(i.price)} · GST {i.gst_percent}%</div>
                    </div>
                    <Button size="icon" variant="ghost" onClick={() => remove(idx)} className="h-7 w-7 text-rose-500"><Trash2 size={13}/></Button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-2">
                    <div>
                      <Label className="text-[10px] text-slate-400">Qty</Label>
                      <Input type="number" value={i.qty} onChange={(e) => update(idx, "qty", e.target.value)} className="h-8 text-sm"/>
                    </div>
                    <div>
                      <Label className="text-[10px] text-slate-400">Price</Label>
                      <Input type="number" value={i.price} onChange={(e) => update(idx, "price", e.target.value)} className="h-8 text-sm"/>
                    </div>
                    <div>
                      <Label className="text-[10px] text-slate-400">Disc</Label>
                      <Input type="number" value={i.discount} onChange={(e) => update(idx, "discount", e.target.value)} className="h-8 text-sm"/>
                    </div>
                  </div>
                  <div className="text-right text-sm font-semibold text-indigo-700 mt-1">
                    {formatINR(i.qty * i.price - i.discount + (i.qty * i.price - i.discount) * (i.gst_percent / 100))}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-slate-100 space-y-2 bg-slate-50/50">
              <div className="flex justify-between text-sm"><span>Subtotal</span><span>{formatINR(totals.subtotal)}</span></div>
              <div className="flex justify-between text-sm"><span>GST</span><span>{formatINR(totals.gst)}</span></div>
              <div className="flex items-center gap-2">
                <Label className="text-sm flex-1">Bill discount</Label>
                <Input type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} className="h-8 w-24 text-right"/>
              </div>
              <div className="flex justify-between text-lg font-semibold pt-2 border-t border-slate-200">
                <span>Total</span><span data-testid="pos-total" className="text-indigo-700">{formatINR(totals.total)}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                {[
                  { v: "cash", l: "Cash", Icon: Banknote },
                  { v: "card", l: "Card", Icon: CreditCard },
                  { v: "upi", l: "UPI", Icon: Smartphone },
                ].map(({ v, l, Icon }) => (
                  <button key={v} data-testid={`pay-${v}`}
                    onClick={() => setPaymentMode(v)}
                    className={`flex flex-col items-center gap-1 py-2 rounded-lg border text-xs font-medium transition-all ${
                      paymentMode === v ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}>
                    <Icon size={16}/>{l}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button data-testid="pos-save-btn" onClick={() => checkout(false)} variant="outline" className="h-12">Save Bill</Button>
                <Button data-testid="pos-print-btn" onClick={() => checkout(true)} className="h-12 bg-emerald-600 hover:bg-emerald-700"><Printer size={16} className="mr-1"/>Save & Print</Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
