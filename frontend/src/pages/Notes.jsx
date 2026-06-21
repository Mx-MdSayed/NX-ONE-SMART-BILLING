import React, { useEffect, useMemo, useState } from "react";
import api, { errMsg } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { PageHeader, EmptyState, Pill } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Pin, PinOff, Search, Pencil, Trash2, CheckCircle2, Clock } from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { format, parseISO } from "date-fns";

const empty = { title: "", body: "", priority: "medium", status: "pending", pinned: false };

const priorityTone = { low: "slate", medium: "sky", high: "rose" };
const statusTone = { pending: "amber", completed: "emerald" };

export default function Notes() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(empty);
  const [filt, setFilt] = useState({ priority: "all", status: "all" });

  const load = () => api.get("/notes").then((r) => setList(r.data));
  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    return list.filter((n) => {
      if (q && !(`${n.title} ${n.body}`.toLowerCase().includes(q.toLowerCase()))) return false;
      if (filt.priority !== "all" && n.priority !== filt.priority) return false;
      if (filt.status !== "all" && n.status !== filt.status) return false;
      return true;
    });
  }, [list, q, filt]);

  const canEdit = (n) => user.role === "admin" || n.created_by_id === user.id;

  const openNew = () => { setEdit(null); setForm(empty); setOpen(true); };
  const openEdit = (n) => { setEdit(n); setForm({ title: n.title, body: n.body, priority: n.priority, status: n.status, pinned: n.pinned }); setOpen(true); };

  const save = async () => {
    if (!form.title.trim()) return toast.error("Title required");
    try {
      if (edit) await api.put(`/notes/${edit.id}`, form);
      else await api.post("/notes", form);
      toast.success("Saved"); setOpen(false); load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const togglePin = async (n) => {
    try { await api.put(`/notes/${n.id}`, { ...n, pinned: !n.pinned }); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  const toggleStatus = async (n) => {
    try { await api.put(`/notes/${n.id}`, { ...n, status: n.status === "pending" ? "completed" : "pending" }); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  const del = async (n) => {
    if (!confirm("Delete this note?")) return;
    try { await api.delete(`/notes/${n.id}`); toast.success("Deleted"); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageHeader title="Business Notes" subtitle="Reminders, follow-ups & important to-dos."
        right={<Button data-testid="add-note-btn" onClick={openNew} className="bg-gradient-to-r from-indigo-500 to-violet-600 hover:opacity-90 shadow-md"><Plus size={16} className="mr-1"/>New Note</Button>}
      />

      <div className="glass rounded-2xl p-4 mb-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2 relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <Input data-testid="notes-search" value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Search notes..." className="pl-9 h-10 bg-white/90"/>
        </div>
        <div>
          <Select value={filt.priority} onValueChange={(v) => setFilt({ ...filt, priority: v })}>
            <SelectTrigger className="h-10 bg-white/90"><SelectValue placeholder="Priority"/></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All priorities</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="low">Low</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Select value={filt.status} onValueChange={(v) => setFilt({ ...filt, status: v })}>
            <SelectTrigger className="h-10 bg-white/90"><SelectValue placeholder="Status"/></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="glass rounded-2xl"><EmptyState title="No notes yet" subtitle="Tap 'New Note' to capture your first reminder." /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence>
            {filtered.map((n) => (
              <motion.div
                key={n.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                whileHover={{ y: -3 }}
                transition={{ type: "spring", stiffness: 280, damping: 22 }}
                data-testid={`note-card-${n.id}`}
                className={`relative glass rounded-2xl p-5 ${n.pinned ? "ring-2 ring-amber-200" : ""}`}
              >
                {n.pinned && (
                  <div className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-amber-400 text-white flex items-center justify-center shadow-md">
                    <Pin size={13} />
                  </div>
                )}
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 className={`font-semibold text-slate-900 truncate ${n.status === "completed" ? "line-through opacity-60" : ""}`}>{n.title}</h3>
                </div>
                <p className={`text-sm text-slate-600 mb-3 line-clamp-4 whitespace-pre-wrap ${n.status === "completed" ? "opacity-60" : ""}`}>{n.body}</p>
                <div className="flex items-center gap-1.5 mb-3 flex-wrap">
                  <Pill tone={priorityTone[n.priority]}>{n.priority.toUpperCase()}</Pill>
                  <Pill tone={statusTone[n.status]}>
                    {n.status === "completed" ? <><CheckCircle2 size={10} className="inline mr-0.5"/>Done</> : <><Clock size={10} className="inline mr-0.5"/>Pending</>}
                  </Pill>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100 pt-2">
                  <div className="truncate">
                    <span className="font-medium text-slate-600">{n.created_by_name}</span> · {format(parseISO(n.created_at), "d MMM, h:mm a")}
                  </div>
                  {canEdit(n) && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button size="icon" variant="ghost" onClick={() => togglePin(n)} className="h-7 w-7" title={n.pinned ? "Unpin" : "Pin"} data-testid={`pin-${n.id}`}>
                        {n.pinned ? <PinOff size={12}/> : <Pin size={12}/>}
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => toggleStatus(n)} className="h-7 w-7 text-emerald-600" title="Toggle status" data-testid={`status-${n.id}`}>
                        <CheckCircle2 size={13}/>
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => openEdit(n)} className="h-7 w-7"><Pencil size={12}/></Button>
                      <Button size="icon" variant="ghost" onClick={() => del(n)} className="h-7 w-7 text-rose-500"><Trash2 size={12}/></Button>
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{edit ? "Edit" : "New"} note</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs text-slate-500">Title</Label>
              <Input data-testid="note-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="h-10 mt-1" autoFocus/>
            </div>
            <div>
              <Label className="text-xs text-slate-500">Details</Label>
              <Textarea data-testid="note-body" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} rows={5} className="mt-1"/>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-xs text-slate-500">Priority</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                  <SelectTrigger data-testid="note-priority" className="h-10 mt-1"><SelectValue/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-slate-500">Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger className="h-10 mt-1"><SelectValue/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input data-testid="note-pinned" type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} className="rounded accent-amber-500"/>
                  Pin to top
                </label>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-testid="save-note-btn" onClick={save} className="bg-gradient-to-r from-indigo-500 to-violet-600 hover:opacity-90">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
