import React, { useEffect, useMemo, useState } from "react";
import api, { errMsg, formatINR } from "@/lib/api";
import { PageHeader } from "@/components/Shared";
import BillSuccessDialog from "@/components/BillSuccessDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty, CommandGroup } from "@/components/ui/command";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { toast } from "sonner";
import {
  Plus, Trash2, ScanLine, Search, Banknote, CreditCard, Smartphone,
  Printer, UserPlus, ChevronDown, Percent, IndianRupee, User, QrCode,
  Calculator, MessageCircle, PauseCircle, RefreshCw, Settings as SettingsIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

const newCustomerEmpty = { name: "", phone: "", gst_number: "", address: "", email: "" };

export default function POS() {
  const nav = useNavigate();
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [settings, setSettings] = useState({});
  const [heldBills, setHeldBills] = useState([]);
  const [cart, setCart] = useState([]);
  const [q, setQ] = useState("");
  const [selectedRow, setSelectedRow] = useState(null);
  const [calcOpen, setCalcOpen] = useState(false);
  const [heldOpen, setHeldOpen] = useState(false);
  const [calcExpr, setCalcExpr] = useState("");

  const [partyId, setPartyId] = useState("walk-in");
  const [custPickerOpen, setCustPickerOpen] = useState(false);
  const [custSearch, setCustSearch] = useState("");
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [newCust, setNewCust] = useState(newCustomerEmpty);

  const [customerType, setCustomerType] = useState("retail");
  const [paymentMode, setPaymentMode] = useState("cash");
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState("amount");

  const [successBill, setSuccessBill] = useState(null);

  useEffect(() => {
    api.get("/products").then((r) => setProducts(r.data.filter((p) => p.status !== false)));
    api.get("/customers").then((r) => setCustomers(r.data));
    api.get("/settings").then((r) => setSettings(r.data)).catch(() => {});
    api.get("/held-bills").then((r) => setHeldBills(r.data)).catch(() => {});
  }, []);

  const reloadHeld = () => api.get("/held-bills").then((r) => setHeldBills(r.data)).catch(() => {});

  const holdCurrent = async () => {
    if (cart.length === 0) return toast.error("Cart is empty");
    try {
      const party = customers.find((c) => c.id === partyId);
      await api.post("/held-bills", {
        party_id: party ? party.id : null,
        party_name: party ? party.name : "Walk-in",
        items: cart.map((i) => ({ product_id: i.product_id, name: i.name, qty: i.qty, price: i.price, gst_percent: i.gst_percent, discount: i.discount })),
        discount: Number(discount) || 0, discount_type: discountType,
        customer_type: customerType, payment_mode: paymentMode,
      });
      toast.success("Bill held");
      setCart([]); setDiscount(0);
      reloadHeld();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const resumeHeld = (b) => {
    setCart((b.items || []).map((it) => {
      const p = products.find((x) => x.id === it.product_id);
      return { ...it, stock: p?.stock || 0, unit: p?.unit || "pcs" };
    }));
    setDiscount(b.discount || 0); setDiscountType(b.discount_type || "amount");
    setCustomerType(b.customer_type || "retail"); setPaymentMode(b.payment_mode || "cash");
    setPartyId(b.party_id || "walk-in");
    api.delete(`/held-bills/${b.id}`).then(reloadHeld);
    setHeldOpen(false);
    toast.success("Bill resumed");
  };

  const newBill = () => {
    if (cart.length > 0 && !confirm("Discard current cart?")) return;
    setCart([]); setDiscount(0); setPartyId("walk-in"); setCustomerType("retail"); setPaymentMode("cash");
  };

  const whatsappShareLast = () => {
    if (!settings.whatsapp_number) return toast.error("Set WhatsApp number in Settings");
    const lines = cart.map((c) => `${c.name} × ${c.qty} = ₹${(c.qty * c.price).toFixed(2)}`).join("%0A");
    const text = `Hi! Your current order from ${settings.company_name}:%0A${lines}%0A%0ATotal: ₹${totals.total.toFixed(2)}`;
    const phone = (settings.whatsapp_number || "").replace(/\D/g, "");
    window.open(`https://wa.me/${phone}?text=${text}`, "_blank");
  };

  const evalCalc = () => {
    try {
      // safe evaluator: allow only numbers and basic ops
      if (!/^[\d\s+\-*/().%]+$/.test(calcExpr)) throw new Error("Invalid");
      // eslint-disable-next-line no-new-func
      const v = Function(`"use strict";return (${calcExpr})`)();
      setCalcExpr(String(v));
    } catch { toast.error("Invalid expression"); }
  };

  const filtered = useMemo(() => {
    if (!q) return products.slice(0, 14);
    const s = q.toLowerCase();
    return products.filter((p) => p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s) || p.barcode === q).slice(0, 28);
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
      return [...c, { product_id: p.id, name: p.name, qty: 1, price: p.selling_price, gst_percent: p.gst_percent, discount: 0, stock: p.stock, unit: p.unit }];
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
    const discAmt = discountType === "percent" ? preDisc * (Number(discount || 0) / 100) : Number(discount || 0);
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

  const reset = () => {
    setCart([]); setDiscount(0); setPartyId("walk-in"); setCustomerType("retail"); setPaymentMode("cash");
  };

  const checkout = async () => {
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
      setSuccessBill(data);
      reset();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="POS Billing" subtitle="Fast checkout — pick customer, add products, print bill in seconds."
        right={
          <div className="flex flex-wrap gap-2">
            <Button data-testid="pos-calc-btn" variant="outline" size="sm" onClick={() => setCalcOpen(true)} className="bg-white h-9 gap-1.5"><Calculator size={14}/>Calculator</Button>
            <Button data-testid="pos-wa-share-btn" variant="outline" size="sm" onClick={whatsappShareLast} className="bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100 h-9 gap-1.5"><MessageCircle size={14}/>WhatsApp</Button>
            <Button data-testid="pos-hold-btn" variant="outline" size="sm" onClick={holdCurrent} className="bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100 h-9 gap-1.5"><PauseCircle size={14}/>Hold</Button>
            <Button data-testid="pos-held-list-btn" variant="outline" size="sm" onClick={() => setHeldOpen(true)} className="bg-white h-9 gap-1.5">Resume{heldBills.length > 0 && <span className="ml-1 text-[10px] bg-amber-500 text-white rounded-full px-1.5">{heldBills.length}</span>}</Button>
            <Button data-testid="pos-newbill-btn" variant="outline" size="sm" onClick={newBill} className="bg-white h-9 gap-1.5"><RefreshCw size={14}/>New Bill</Button>
            <Button data-testid="pos-settings-shortcut" variant="outline" size="icon" onClick={() => nav("/settings")} className="bg-white h-9 w-9"><SettingsIcon size={14}/></Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Products (narrower) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass rounded-2xl p-4">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
              <Input
                data-testid="pos-search"
                value={q} onChange={(e) => setQ(e.target.value)}
                placeholder="Search product / SKU / barcode..."
                className="pl-10 h-12 text-base bg-white"
                autoFocus
              />
              <ScanLine size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"/>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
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

        {/* Cart (wider) */}
        <div className="lg:col-span-7">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col min-h-[78vh] sticky top-4">
            {/* Customer & type */}
            <div className="p-4 border-b border-slate-100 bg-gradient-to-b from-indigo-50/40 to-transparent">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <Label className="text-[11px] uppercase tracking-wider text-slate-500 flex items-center gap-1.5"><User size={12} className="text-indigo-500"/>Customer</Label>
                  <div className="flex gap-2 mt-1">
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
                              <CommandItem value="walk-in" onSelect={() => { setPartyId("walk-in"); setCustPickerOpen(false); }} className="cursor-pointer">
                                <User size={14} className="mr-2 text-slate-400"/>
                                <div className="flex-1">
                                  <div className="text-sm font-medium">Walk-in customer</div>
                                  <div className="text-[11px] text-slate-500">No customer details</div>
                                </div>
                              </CommandItem>
                              {filteredCustomers.map((c) => (
                                <CommandItem key={c.id} value={c.id} onSelect={() => { setPartyId(c.id); setCustPickerOpen(false); }} className="cursor-pointer" data-testid={`pos-customer-opt-${c.id}`}>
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
                </div>
                <div>
                  <Label className="text-[11px] uppercase tracking-wider text-slate-500">Customer Type</Label>
                  <Select value={customerType} onValueChange={setCustomerType}>
                    <SelectTrigger data-testid="pos-customer-type" className="h-11 mt-1 bg-white"><SelectValue/></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="retail">Retail</SelectItem>
                      <SelectItem value="wholesale">Wholesale</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Cart table */}
            <div className="flex-1 overflow-y-auto px-4 py-2">
              {cart.length === 0 ? (
                <div className="text-center py-16 text-sm text-slate-400">Cart is empty. Tap a product to add.</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                      <TableHead className="w-[34%]">Product</TableHead>
                      <TableHead className="w-[12%] text-right">Qty</TableHead>
                      <TableHead className="w-[14%] text-right">Rate</TableHead>
                      <TableHead className="w-[12%] text-right">Disc</TableHead>
                      <TableHead className="w-[8%] text-right">GST</TableHead>
                      <TableHead className="w-[16%] text-right">Total</TableHead>
                      <TableHead className="w-[4%]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cart.map((i, idx) => {
                      const line = i.qty * i.price - i.discount;
                      const total = line + line * (i.gst_percent / 100);
                      const isSel = selectedRow === idx;
                      return (
                        <TableRow
                          key={idx}
                          data-testid={`cart-row-${idx}`}
                          onClick={() => setSelectedRow(idx)}
                          className={`cursor-pointer transition-colors ${isSel ? "bg-indigo-50/70 ring-1 ring-indigo-200" : ""}`}
                        >
                          <TableCell>
                            <div className="font-medium text-slate-900 line-clamp-1">{i.name}</div>
                            <div className="text-[10px] text-slate-500">{i.unit} · stock {i.stock}</div>
                          </TableCell>
                          <TableCell><Input type="number" value={i.qty} onChange={(e) => update(idx, "qty", e.target.value)} className="h-8 text-sm text-right"/></TableCell>
                          <TableCell><Input type="number" value={i.price} onChange={(e) => update(idx, "price", e.target.value)} className="h-8 text-sm text-right"/></TableCell>
                          <TableCell><Input type="number" value={i.discount} onChange={(e) => update(idx, "discount", e.target.value)} className="h-8 text-sm text-right"/></TableCell>
                          <TableCell className="text-right text-xs text-slate-500">{i.gst_percent}%</TableCell>
                          <TableCell className="text-right text-sm font-semibold text-indigo-700">{formatINR(total)}</TableCell>
                          <TableCell>
                            <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); remove(idx); }} className="h-7 w-7 text-rose-500"><Trash2 size={13}/></Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </div>

            {/* Sticky footer summary */}
            <div className="border-t border-slate-100 bg-slate-50/50">
              {paymentMode === "upi" && (settings.upi_id || settings.qr_code_url) && (
                <div className="px-4 py-3 bg-gradient-to-r from-violet-50 to-indigo-50 border-b border-indigo-100">
                  <div className="flex items-center gap-3">
                    {settings.qr_code_url ? (
                      <img src={settings.qr_code_url} alt="UPI QR" className="w-20 h-20 rounded-lg border border-white shadow-sm bg-white object-contain"/>
                    ) : (
                      <div className="w-20 h-20 rounded-lg border-2 border-dashed border-indigo-200 bg-white flex items-center justify-center">
                        <QrCode size={28} className="text-indigo-300"/>
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-indigo-600 font-medium">Scan & Pay</div>
                      <div data-testid="pos-upi-id" className="font-mono text-sm text-slate-900 truncate">{settings.upi_id || "Add UPI in Settings"}</div>
                      <div className="text-xs text-slate-500 mt-0.5">Show this code to your customer.</div>
                    </div>
                  </div>
                </div>
              )}
              <div className="p-4 space-y-2">
                <div className="flex justify-between text-sm"><span>Subtotal</span><span>{formatINR(totals.subtotal)}</span></div>
                <div className="flex justify-between text-sm"><span>GST</span><span>{formatINR(totals.gst)}</span></div>

                <div className="flex items-center gap-2">
                  <Label className="text-sm flex-1">Discount</Label>
                  <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-white">
                    <button data-testid="disc-amount-btn" onClick={() => setDiscountType("amount")} className={`px-2.5 py-1.5 text-xs flex items-center gap-1 ${discountType === "amount" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}><IndianRupee size={12}/>Amt</button>
                    <button data-testid="disc-percent-btn" onClick={() => setDiscountType("percent")} className={`px-2.5 py-1.5 text-xs flex items-center gap-1 ${discountType === "percent" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}><Percent size={12}/>%</button>
                  </div>
                  <Input data-testid="pos-discount-input" type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} className="h-8 w-24 text-right" placeholder="0"/>
                </div>
                {Number(discount) > 0 && (
                  <div className="flex justify-between text-xs text-rose-600">
                    <span>{discountType === "percent" ? `Less ${discount}%` : "Less discount"}</span>
                    <span>- {formatINR(totals.discAmt)}</span>
                  </div>
                )}

                <div className="flex justify-between text-xl font-semibold pt-2 border-t border-slate-200">
                  <span>Total</span><span data-testid="pos-total" className="text-indigo-700">{formatINR(totals.total)}</span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  {[
                    { v: "cash", l: "Cash", Icon: Banknote },
                    { v: "card", l: "Card", Icon: CreditCard },
                    { v: "upi", l: "UPI", Icon: Smartphone },
                  ].map(({ v, l, Icon }) => (
                    <button key={v} data-testid={`pay-${v}`} onClick={() => setPaymentMode(v)}
                      className={`flex flex-col items-center gap-1 py-2.5 rounded-lg border text-xs font-medium transition-all ${
                        paymentMode === v ? "bg-gradient-to-br from-indigo-500 to-violet-600 text-white border-indigo-600 shadow-md" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}>
                      <Icon size={18}/>{l}
                    </button>
                  ))}
                </div>

                <div className="pt-2">
                  <Button data-testid="pos-checkout-btn" onClick={checkout} className="w-full h-14 text-base bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-90 shadow-md">
                    <Printer size={18} className="mr-2"/>Save & Generate Bill · {formatINR(totals.total)}
                  </Button>
                </div>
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
            <div><Label className="text-xs text-slate-500">Customer Name <span className="text-rose-500">*</span></Label><Input data-testid="new-cust-name" value={newCust.name} onChange={(e) => setNewCust({ ...newCust, name: e.target.value })} className="h-10 mt-1" autoFocus/></div>
            <div><Label className="text-xs text-slate-500">Mobile Number</Label><Input data-testid="new-cust-phone" value={newCust.phone} onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })} className="h-10 mt-1" inputMode="tel"/></div>
            <div><Label className="text-xs text-slate-500">GST Number (optional)</Label><Input data-testid="new-cust-gst" value={newCust.gst_number} onChange={(e) => setNewCust({ ...newCust, gst_number: e.target.value })} className="h-10 mt-1 font-mono"/></div>
            <div><Label className="text-xs text-slate-500">Address (optional)</Label><Input data-testid="new-cust-address" value={newCust.address} onChange={(e) => setNewCust({ ...newCust, address: e.target.value })} className="h-10 mt-1"/></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setQuickAddOpen(false)}>Cancel</Button>
            <Button data-testid="save-new-cust-btn" onClick={saveNewCustomer} className="bg-indigo-600 hover:bg-indigo-700"><Plus size={14} className="mr-1"/>Add & Select</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BillSuccessDialog
        open={!!successBill}
        onClose={() => setSuccessBill(null)}
        bill={successBill}
        onNew={() => {}}
      />

      {/* Calculator */}
      <Dialog open={calcOpen} onOpenChange={setCalcOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader><DialogTitle>Calculator</DialogTitle></DialogHeader>
          <Input data-testid="calc-display" value={calcExpr} onChange={(e) => setCalcExpr(e.target.value)} className="h-12 text-right text-lg font-mono" placeholder="0" autoFocus/>
          <div className="grid grid-cols-4 gap-2">
            {["7","8","9","/","4","5","6","*","1","2","3","-","0",".","C","+"].map((k) => (
              <button key={k} onClick={() => k === "C" ? setCalcExpr("") : setCalcExpr((s) => s + k)}
                className={`h-11 rounded-lg font-semibold transition-colors ${["/","*","-","+"].includes(k) ? "bg-indigo-50 text-indigo-700 hover:bg-indigo-100" : k === "C" ? "bg-rose-50 text-rose-600 hover:bg-rose-100" : "bg-slate-50 hover:bg-slate-100"}`}>{k}</button>
            ))}
          </div>
          <Button data-testid="calc-equals" onClick={evalCalc} className="w-full bg-indigo-600 hover:bg-indigo-700">=</Button>
        </DialogContent>
      </Dialog>

      {/* Held bills */}
      <Dialog open={heldOpen} onOpenChange={setHeldOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Held bills ({heldBills.length})</DialogTitle></DialogHeader>
          {heldBills.length === 0 ? <p className="text-sm text-slate-500 py-6 text-center">No held bills. Tap "Hold" while a cart is open to park it for later.</p> :
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {heldBills.map((b) => (
                <button key={b.id} data-testid={`held-${b.id}`} onClick={() => resumeHeld(b)} className="w-full text-left rounded-xl border border-slate-200 p-3 hover:border-indigo-300 hover:bg-indigo-50/30 transition-colors">
                  <div className="flex justify-between">
                    <span className="font-medium">{b.party_name}</span>
                    <span className="text-xs text-slate-500">{b.created_at?.slice(0,16).replace("T", " ")}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">{b.items.length} items</div>
                </button>
              ))}
            </div>
          }
        </DialogContent>
      </Dialog>
    </div>
  );
}
