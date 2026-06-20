import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { formatINR, errMsg } from "@/lib/api";
import { PageHeader, Pill } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { Eye, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";

export default function Sales() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");

  const load = () => api.get("/sales").then((r) => setList(r.data));
  useEffect(() => { load(); }, []);

  const del = async (s) => {
    if (!confirm(`Delete ${s.number}?`)) return;
    try { await api.delete(`/sales/${s.id}`); toast.success("Deleted"); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  const filtered = list.filter((s) => !q || s.number.includes(q) || s.party_name.toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <PageHeader title="Sales" subtitle="All your invoices, neatly stacked." />
      <div className="glass rounded-2xl p-4 mb-4">
        <div className="relative max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search invoice or customer..." className="pl-9 h-10 bg-white"/>
        </div>
      </div>
      <div className="glass rounded-2xl overflow-hidden">
        <Table>
          <TableHeader><TableRow className="bg-slate-50/80">
            <TableHead>Invoice</TableHead><TableHead>Date</TableHead><TableHead>Customer</TableHead>
            <TableHead>Type</TableHead><TableHead>Payment</TableHead><TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {filtered.map((s) => (
              <TableRow key={s.id} data-testid={`sale-row-${s.id}`}>
                <TableCell className="font-mono text-xs">{s.number}</TableCell>
                <TableCell className="text-sm">{s.created_at?.slice(0,10)}</TableCell>
                <TableCell>{s.party_name}</TableCell>
                <TableCell><Pill tone={s.customer_type === "wholesale" ? "indigo" : "slate"}>{(s.customer_type || "retail").toUpperCase()}</Pill></TableCell>
                <TableCell><Pill tone={s.payment_mode === "credit" ? "amber" : "emerald"}>{s.payment_mode.toUpperCase()}</Pill></TableCell>
                <TableCell className="text-right font-semibold text-indigo-700">{formatINR(s.total)}</TableCell>
                <TableCell className="text-right">
                  <Button size="icon" variant="ghost" asChild><Link to={`/invoice/${s.id}`}><Eye size={14}/></Link></Button>
                  {user.role === "admin" && <Button size="icon" variant="ghost" onClick={() => del(s)} className="text-rose-600"><Trash2 size={14}/></Button>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
