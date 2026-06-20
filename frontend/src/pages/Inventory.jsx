import React, { useEffect, useState } from "react";
import api, { errMsg, formatINR } from "@/lib/api";
import { PageHeader, Pill } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Settings2 } from "lucide-react";
import { toast } from "sonner";

export default function Inventory() {
  const [products, setProducts] = useState([]);
  const [history, setHistory] = useState([]);
  const [open, setOpen] = useState(false);
  const [pid, setPid] = useState("");
  const [qty, setQty] = useState(0);
  const [reason, setReason] = useState("");

  const load = async () => {
    const [p, h] = await Promise.all([api.get("/products"), api.get("/stock-history")]);
    setProducts(p.data); setHistory(h.data);
  };
  useEffect(() => { load(); }, []);

  const adjust = async () => {
    try {
      await api.post(`/products/${pid}/adjust`, { product_id: pid, qty_change: Number(qty), reason });
      toast.success("Stock adjusted");
      setOpen(false); setPid(""); setQty(0); setReason(""); load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageHeader title="Inventory" subtitle="Current stock and movements."
        right={<Button data-testid="adjust-stock-btn" onClick={() => setOpen(true)} className="bg-indigo-600 hover:bg-indigo-700"><Settings2 size={16} className="mr-1"/>Adjust Stock</Button>}
      />
      <Tabs defaultValue="current">
        <TabsList className="mb-4">
          <TabsTrigger value="current" data-testid="tab-current">Current stock</TabsTrigger>
          <TabsTrigger value="history" data-testid="tab-history">Stock history</TabsTrigger>
        </TabsList>
        <TabsContent value="current">
          <div className="glass rounded-2xl overflow-hidden">
            <Table>
              <TableHeader><TableRow className="bg-slate-50/80">
                <TableHead>Product</TableHead><TableHead>SKU</TableHead>
                <TableHead className="text-right">Stock</TableHead><TableHead className="text-right">Min</TableHead>
                <TableHead className="text-right">Value</TableHead><TableHead>Status</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {products.map((p) => {
                  const status = p.stock <= 0 ? "out" : p.stock <= p.min_stock ? "low" : "ok";
                  return (
                    <TableRow key={p.id} data-testid={`inv-row-${p.id}`}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                      <TableCell className="text-right">{p.stock} {p.unit}</TableCell>
                      <TableCell className="text-right text-slate-500 text-sm">{p.min_stock}</TableCell>
                      <TableCell className="text-right">{formatINR(p.stock * p.purchase_price)}</TableCell>
                      <TableCell><Pill tone={status === "ok" ? "emerald" : status === "low" ? "amber" : "rose"}>
                        {status === "ok" ? "In Stock" : status === "low" ? "Low" : "Out"}
                      </Pill></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
        <TabsContent value="history">
          <div className="glass rounded-2xl overflow-hidden">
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
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Adjust stock</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Product</Label>
              <Select value={pid} onValueChange={setPid}>
                <SelectTrigger className="h-10 mt-1"><SelectValue placeholder="Choose"/></SelectTrigger>
                <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} ({p.stock} {p.unit})</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Qty change (use negative for damage/loss)</Label>
              <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} className="h-10 mt-1"/>
            </div>
            <div>
              <Label>Reason</Label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Damage, return, recount..." className="h-10 mt-1"/>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-testid="confirm-adjust-btn" onClick={adjust} className="bg-indigo-600 hover:bg-indigo-700">Apply</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
