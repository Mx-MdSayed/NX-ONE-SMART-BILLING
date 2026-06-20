import React, { useEffect, useState } from "react";
import api, { errMsg } from "@/lib/api";
import { PageHeader, EmptyState } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function Categories() {
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [name, setName] = useState("");

  const load = () => api.get("/categories").then((r) => setList(r.data));
  useEffect(() => { load(); }, []);

  const save = async () => {
    try {
      if (edit) await api.put(`/categories/${edit.id}`, { name });
      else await api.post("/categories", { name });
      toast.success("Saved");
      setOpen(false); setName(""); setEdit(null);
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const del = async (c) => {
    if (!confirm(`Delete ${c.name}?`)) return;
    try { await api.delete(`/categories/${c.id}`); toast.success("Deleted"); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageHeader
        title="Categories"
        subtitle="Organise products with simple groups."
        right={<Button data-testid="add-category-btn" onClick={() => { setEdit(null); setName(""); setOpen(true); }} className="bg-indigo-600 hover:bg-indigo-700"><Plus size={16} className="mr-1"/>New Category</Button>}
      />

      <div className="glass rounded-2xl overflow-hidden">
        {list.length === 0 ? <EmptyState title="No categories yet" subtitle="Create your first category to start grouping products." /> : (
          <Table>
            <TableHeader><TableRow className="bg-slate-50/80">
              <TableHead>Name</TableHead><TableHead className="w-32">Created</TableHead><TableHead className="w-28 text-right">Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {list.map((c) => (
                <TableRow key={c.id} data-testid={`category-row-${c.id}`}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-xs text-slate-500">{c.created_at?.slice(0,10)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => { setEdit(c); setName(c.name); setOpen(true); }}><Pencil size={14}/></Button>
                    <Button size="icon" variant="ghost" onClick={() => del(c)} className="text-rose-600"><Trash2 size={14}/></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit ? "Edit" : "New"} category</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Label>Name</Label>
            <Input data-testid="category-name-input" value={name} onChange={(e) => setName(e.target.value)} className="h-11" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-testid="save-category-btn" onClick={save} className="bg-indigo-600 hover:bg-indigo-700">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
