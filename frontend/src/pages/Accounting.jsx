import React, { useEffect, useMemo, useState } from "react";
import api, { errMsg, formatINR } from "@/lib/api";
import { PageHeader, Pill } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { Plus, TrendingUp, TrendingDown, Wallet } from "lucide-react";
import { toast } from "sonner";

export default function Accounting() {
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ type: "income", amount: 0, category: "", note: "" });

  const load = () => api.get("/cash-entries").then((r) => setList(r.data));
  useEffect(() => { load(); }, []);

  const stats = useMemo(() => {
    const income = list.filter((c) => c.type === "income").reduce((a, b) => a + b.amount, 0);
    const expense = list.filter((c) => c.type === "expense").reduce((a, b) => a + b.amount, 0);
    return { income, expense, balance: income - expense };
  }, [list]);

  const save = async () => {
    try {
      await api.post("/cash-entries", { ...form, amount: Number(form.amount) });
      toast.success("Saved"); setOpen(false); load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageHeader title="Accounting" subtitle="Cash book, income & expenses."
        right={<Button data-testid="new-entry-btn" onClick={() => setOpen(true)} className="bg-indigo-600 hover:bg-indigo-700"><Plus size={16} className="mr-1"/>New Entry</Button>}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-slate-500">Total Income</span>
            <TrendingUp className="text-emerald-500" size={18}/>
          </div>
          <div data-testid="acc-income" className="text-2xl font-semibold mt-2">{formatINR(stats.income)}</div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-slate-500">Total Expense</span>
            <TrendingDown className="text-rose-500" size={18}/>
          </div>
          <div data-testid="acc-expense" className="text-2xl font-semibold mt-2">{formatINR(stats.expense)}</div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-slate-500">Cash Balance</span>
            <Wallet className="text-indigo-500" size={18}/>
          </div>
          <div data-testid="acc-balance" className="text-2xl font-semibold mt-2 text-indigo-700">{formatINR(stats.balance)}</div>
        </div>
      </div>

      <div className="glass rounded-2xl overflow-hidden">
        <Table>
          <TableHeader><TableRow className="bg-slate-50/80">
            <TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Category</TableHead>
            <TableHead>Note</TableHead><TableHead className="text-right">Amount</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {list.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="text-xs">{c.created_at?.slice(0,10)}</TableCell>
                <TableCell><Pill tone={c.type === "income" ? "emerald" : "rose"}>{c.type}</Pill></TableCell>
                <TableCell>{c.category}</TableCell>
                <TableCell className="text-sm text-slate-600">{c.note}</TableCell>
                <TableCell className={`text-right font-semibold ${c.type === "income" ? "text-emerald-700" : "text-rose-700"}`}>
                  {c.type === "income" ? "+" : "-"} {formatINR(c.amount)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New entry</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                <SelectTrigger className="h-10 mt-1"><SelectValue/></SelectTrigger>
                <SelectContent>
                  <SelectItem value="income">Income</SelectItem>
                  <SelectItem value="expense">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Category</Label><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="h-10 mt-1" placeholder="e.g. Rent, Salary, Other Income"/></div>
            <div><Label>Amount</Label><Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="h-10 mt-1"/></div>
            <div><Label>Note</Label><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="h-10 mt-1"/></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-testid="save-entry-btn" onClick={save} className="bg-indigo-600 hover:bg-indigo-700">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
