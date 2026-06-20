import React, { useEffect, useMemo, useState } from "react";
import api, { errMsg, formatINR } from "@/lib/api";
import { PageHeader } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty, CommandGroup } from "@/components/ui/command";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Plus, Trash2, ScanLine, Search, Banknote, CreditCard, Smartphone,
  Printer, UserPlus, ChevronDown, Percent, IndianRupee, User,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

const newCustomerEmpty = { name: "", phone: "", gst_number: "", address: "", email: "" };

export default function POS() {
  const nav = useNavigate();
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [cart, setCart] = useState([]);
  const [q, setQ] = useState("");

  // Customer state
  const [partyId, setPartyId] = useState("walk-in");
  const [custPickerOpen, setCustPickerOpen] = useState(false);
  const [custSearch, setCustSearch] = useState("");
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [newCust, setNewCust] = useState(newCustomerEmpty);

  // Bill state
  const [customerType, setCustomerType] = useState("retail");
  const [paymentMode, setPaymentMode] = useState("cash");
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState("amount"); // "amount" | "percent"

  useEffect(() => {
    api.get("/products").then((r) => setProducts(r.data.filter((p) => p.status !== false)));
    api.get("/customers").then((r) => setCustomers(r.data));
  }, []);

  const filtered = useMemo(() => {
    if (!q) return products.slice(0, 12);
    const s = q.toLowerCase();
    return products.filter((p) => p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s) || p.barcode === q).slice(0, 24);
  }, [products, q]);

  const filteredCustomers = useMemo(() => {
    if (!custSearch) return customers.slice(0, 20);
    const s = custSearch.toLowerCase();
    return customers.filter((c) => c.name.toLowerCase().includes(s) || (c.phone || "").includes(custSearch)).slice(0, 20);
  }, [customers, custSearch]);

  const selectedCustomer = customers.find((c) => c.id === partyId);
  const selectedLabel = partyId === "walk-in" ? "Walk-in customer" : (selectedCustomer?.name || "Choose customer");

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
    const preDisc = sub + gst;
    const discAmt = discountType === "percent"
      ? preDisc * (Number(discount || 0) / 100)
      : Number(discount || 0);
    return { subtotal: sub, gst, discAmt, total: preDisc - discAmt };
  }, [cart, discount, discountType]);

  const saveNewCustomer = async () => {
    if (!newCust.name.trim()) return toast.error("Name is required");
    try {
      const { data } = await api.post("/customers", newCust);
      setCustomers((c) => [...c, data]);
      setPartyId(data.id);
      setQuickAddOpen(false);
      setNewCust(newCustomerEmpty);
      setCustPickerOpen(false);
      toast.success(`Customer ${data.name} added`);
    } catch (e) { toast.error(errMsg(e)); }
  };

  const checkout = async (printAfter = false) => {
    if (cart.length === 0) return toast.error("Cart is empty");
    try {
      const party = customers.find((c) => c.id === partyId);
      const { data } = await api.post("/sales", {
        party_id: party ? party.id : null,
        party_name: party ? party.name : "Walk-in",
        items: cart.map((i) => ({ product_id: i.product_id, name: i.name, qty: i.qty, price: i.price, gst_percent: i.gst_percent, discount: i.discount })),
        discount: Number(discount) || 0,
        discount_type: discountType,
        customer_type: customerType,
        payment_mode: paymentMode,
      });
      toast.success(`Bill ${data.number} saved`);
      setCart([]); setDiscount(0); setPartyId("walk-in"); setCustomerType("retail");
      if (printAfter) nav(`/invoice/${data.id}`);
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="POS Billing" subtitle="Fast checkout — pick customer, add products, print bill in seconds." />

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
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[82vh] sticky top-4">
            {/* Customer & type */}
            <div className="p-4 border-b border-slate-100 space-y-3 bg-gradient-to-b from-indigo-50/30 to-transparent">
              <div className="flex items-center gap-2">
                <User size={14} className="text-indigo-500"/>
                <Label className="text-[11px] uppercase tracking-wider text-slate-500">Customer</Label>
              </div>
              <div className="flex gap-2">
                <Popover open={custPickerOpen} onOpenChange={setCustPickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      data-testid="pos-customer-trigger"
                      variant="outline"
                      className="flex-1 h-11 justify-between bg-white text-left font-normal"
                    >
                      <span className="truncate">
                        <span className="font-medium text-slate-900">{selectedLabel}</span>
                        {selectedCustomer?.phone && <span className="text-xs text-slate-500 ml-2">{selectedCustomer.phone}</span>}
                      </span>
                      <ChevronDown size={14} className="text-slate-400 ml-2 shrink-0"/>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="p-0 w-[--radix-popover-trigger-width]" align="start">
                    <Command shouldFilter={false}>
                      <CommandInput
                        data-testid="pos-customer-search"
                        placeholder="Search by name or mobile..."
                        value={custSearch} onValueChange={setCustSearch}
                      />
                      <CommandList className="max-h-72">
                        <CommandEmpty>No customer found.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            value="walk-in"
                            onSelect={() => { setPartyId("walk-in"); setCustPickerOpen(false); }}
                            className="cursor-pointer"
                          >
                            <User size={14} className="mr-2 text-slate-400"/>
                            <div className="flex-1">
                              <div className="text-sm font-medium">Walk-in customer</div>
                              <div className="text-[11px] text-slate-500">No customer details</div>
                            </div>
                          </CommandItem>
                          {filteredCustomers.map((c) => (
                            <CommandItem
                              key={c.id} value={c.id}
                              onSelect={() => { setPartyId(c.id); setCustPickerOpen(false); }}
                              className="cursor-pointer"
                              data-testid={`pos-customer-opt-${c.id}`}
                            >
                              <div className="flex-1">
                                <div className="text-sm font-medium">{c.name}</div>
                                <div className="text-[11px] text-slate-500">{c.phone || "No phone"} {c.gst_number && `· GST ${c.gst_number}`}</div>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <Button
                  data-testid="pos-quick-add-btn"
                  variant="outline"
                  onClick={() => { setNewCust(newCustomerEmpty); setQuickAddOpen(true); }}
                  className="h-11 px-3 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                  title="Add new customer"
                >
                  <UserPlus size={16}/>
                </Button>
              </div>

              <div>
                <Label className="text-[11px] uppercase tracking-wider text-slate-500">Customer type</Label>
                <Select value={customerType} onValueChange={setCustomerType}>
                  <SelectTrigger data-testid="pos-customer-type" className="h-10 mt-1 bg-white"><SelectValue/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="retail">Retail</SelectItem>
                    <SelectItem value="wholesale">Wholesale</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Items */}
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

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 space-y-2 bg-slate-50/50">
              <div className="flex justify-between text-sm"><span>Subtotal</span><span>{formatINR(totals.subtotal)}</span></div>
              <div className="flex justify-between text-sm"><span>GST</span><span>{formatINR(totals.gst)}</span></div>

              {/* Discount row */}
              <div className="flex items-center gap-2">
                <Label className="text-sm flex-1">Discount</Label>
                <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-white">
                  <button
                    data-testid="disc-amount-btn"
                    onClick={() => setDiscountType("amount")}
                    className={`px-2.5 py-1.5 text-xs flex items-center gap-1 ${discountType === "amount" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}
                  ><IndianRupee size={12}/>Amt</button>
                  <button
                    data-testid="disc-percent-btn"
                    onClick={() => setDiscountType("percent")}
                    className={`px-2.5 py-1.5 text-xs flex items-center gap-1 ${discountType === "percent" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}
                  ><Percent size={12}/>%</button>
                </div>
                <Input
                  data-testid="pos-discount-input"
                  type="number" value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="h-8 w-20 text-right"
                  placeholder="0"
                />
              </div>
              {Number(discount) > 0 && (
                <div className="flex justify-between text-xs text-rose-600">
                  <span>{discountType === "percent" ? `Less ${discount}%` : "Less discount"}</span>
                  <span>- {formatINR(totals.discAmt)}</span>
                </div>
              )}

              <div className="flex justify-between text-lg font-semibold pt-2 border-t border-slate-200">
                <span>Total</span><span data-testid="pos-total" className="text-indigo-700">{formatINR(totals.total)}</span>
              </div>

              {/* Payment mode */}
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

              {/* CTAs */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button data-testid="pos-save-btn" onClick={() => checkout(false)} variant="outline" className="h-12">Save Bill</Button>
                <Button data-testid="pos-print-btn" onClick={() => checkout(true)} className="h-12 bg-emerald-600 hover:bg-emerald-700"><Printer size={16} className="mr-1"/>Save & Print</Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Add Customer */}
      <Dialog open={quickAddOpen} onOpenChange={setQuickAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Quick add customer</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs text-slate-500">Customer Name <span className="text-rose-500">*</span></Label>
              <Input data-testid="new-cust-name" value={newCust.name} onChange={(e) => setNewCust({ ...newCust, name: e.target.value })} className="h-10 mt-1" autoFocus/>
            </div>
            <div>
              <Label className="text-xs text-slate-500">Mobile Number <span className="text-rose-500">*</span></Label>
              <Input data-testid="new-cust-phone" value={newCust.phone} onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })} className="h-10 mt-1" inputMode="tel"/>
            </div>
            <div>
              <Label className="text-xs text-slate-500">GST Number <span className="text-slate-400">(optional)</span></Label>
              <Input data-testid="new-cust-gst" value={newCust.gst_number} onChange={(e) => setNewCust({ ...newCust, gst_number: e.target.value })} className="h-10 mt-1 font-mono"/>
            </div>
            <div>
              <Label className="text-xs text-slate-500">Address <span className="text-slate-400">(optional)</span></Label>
              <Input data-testid="new-cust-address" value={newCust.address} onChange={(e) => setNewCust({ ...newCust, address: e.target.value })} className="h-10 mt-1"/>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setQuickAddOpen(false)}>Cancel</Button>
            <Button data-testid="save-new-cust-btn" onClick={saveNewCustomer} className="bg-indigo-600 hover:bg-indigo-700">
              <Plus size={14} className="mr-1"/>Add & Select
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
