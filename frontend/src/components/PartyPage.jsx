import React, { useEffect, useState, useMemo } from "react";
import api, { errMsg, formatINR } from "@/lib/api";
import { PageHeader, EmptyState } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { Plus, Pencil, Trash2, Search } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";

const empty = { name: "", phone: "", email: "", address: "", gst_number: "" };

function PartyPage({ kind, title, subtitle }) {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [sales, setSales] = useState([]);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(empty);
  const [q, setQ] = useState("");

  const load = async () => {
    const r = await api.get(`/${kind}s`);
    setList(r.data);
    if (kind === "customer") {
      const s = await api.get("/sales");
      setSales(s.data);
    } else {
      const p = await api.get("/purchases");
      setSales(p.data);
    }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line

  const stats = useMemo(() => {
    const m = {};
    sales.forEach((s) => {
      if (!s.party_id) return;
      m[s.party_id] = (m[s.party_id] || 0) + s.total;
    });
    return m;
  }, [sales]);

  const filtered = list.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || p.phone.includes(q));

  const save = async () => {
    try {
      if (edit) await api.put(`/${kind}s/${edit.id}`, form);
      else await api.post(`/${kind}s`, form);
      toast.success("Saved"); setOpen(false); load();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const del = async (p) => {
    if (!confirm(`Delete ${p.name}?`)) return;
    try { await api.delete(`/${kind}s/${p.id}`); toast.success("Deleted"); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageHeader title={title} subtitle={subtitle}
        right={<Button data-testid={`add-${kind}-btn`} onClick={() => { setEdit(null); setForm(empty); setOpen(true); }} className="bg-indigo-600 hover:bg-indigo-700"><Plus size={16} className="mr-1"/>New</Button>}
      />

      <div className="glass rounded-2xl p-4 mb-4">
        <div className="relative max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <Input value={q} onChange={(e)=>setQ(e.target.value)} placeholder={`Search ${kind}...`} className="pl-9 h-10 bg-white/90"/>
        </div>
      </div>

      <div className="glass rounded-2xl overflow-hidden">
        {filtered.length === 0 ? <EmptyState title={`No ${kind}s yet`} /> : (
          <Table>
            <TableHeader><TableRow className="bg-slate-50/80">
              <TableHead>Name</TableHead><TableHead>Phone</TableHead><TableHead>Email</TableHead>
              <TableHead>GST</TableHead><TableHead className="text-right">{kind==="customer"?"Total Sold":"Total Purchased"}</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {filtered.map((p) => (
                <TableRow key={p.id} data-testid={`${kind}-row-${p.id}`}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell className="text-sm">{p.phone || "—"}</TableCell>
                  <TableCell className="text-sm">{p.email || "—"}</TableCell>
                  <TableCell className="text-xs font-mono">{p.gst_number || "—"}</TableCell>
                  <TableCell className="text-right font-semibold">{formatINR(stats[p.id] || 0)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => { setEdit(p); setForm({ ...p }); setOpen(true); }}><Pencil size={14}/></Button>
                    {user.role === "admin" && <Button size="icon" variant="ghost" onClick={() => del(p)} className="text-rose-600"><Trash2 size={14}/></Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit ? "Edit" : "New"} {kind}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {[["Name","name"],["Phone","phone"],["Email","email"],["Address","address"],["GST Number","gst_number"]].map(([lab, key]) => (
              <div key={key}>
                <Label className="text-xs text-slate-500">{lab}</Label>
                <Input value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="h-10 mt-1"/>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-testid={`save-${kind}-btn`} onClick={save} className="bg-indigo-600 hover:bg-indigo-700">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PartyPage;
