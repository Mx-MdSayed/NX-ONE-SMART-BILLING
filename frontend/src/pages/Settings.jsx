import React, { useEffect, useState } from "react";
import api, { errMsg } from "@/lib/api";
import { PageHeader } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

const fields = [
  ["Company Name", "company_name"],
  ["Address", "address"],
  ["GST Number", "gst_number"],
  ["Phone", "phone"],
  ["Email", "email"],
  ["Logo URL", "logo_url"],
  ["Invoice Footer", "invoice_footer"],
];

export default function Settings() {
  const [s, setS] = useState(null);

  useEffect(() => { api.get("/settings").then((r) => setS(r.data)); }, []);

  const save = async () => {
    try { await api.put("/settings", s); toast.success("Settings saved"); }
    catch (e) { toast.error(errMsg(e)); }
  };

  if (!s) return <div className="text-slate-500">Loading...</div>;

  return (
    <div>
      <PageHeader title="Settings" subtitle="Company profile, invoice & preferences." />
      <div className="glass rounded-2xl p-6 max-w-2xl">
        <div className="grid grid-cols-2 gap-3">
          {fields.map(([lab, key]) => (
            <div key={key} className={key === "address" || key === "invoice_footer" ? "col-span-2" : ""}>
              <Label className="text-xs text-slate-500">{lab}</Label>
              <Input data-testid={`settings-${key}`} value={s[key] || ""} onChange={(e) => setS({ ...s, [key]: e.target.value })} className="h-10 mt-1"/>
            </div>
          ))}
          <div>
            <Label className="text-xs text-slate-500">Currency</Label>
            <Input value={s.currency} onChange={(e) => setS({ ...s, currency: e.target.value })} className="h-10 mt-1"/>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Default Invoice Template</Label>
            <Select value={s.invoice_template} onValueChange={(v) => setS({ ...s, invoice_template: v })}>
              <SelectTrigger className="h-10 mt-1"><SelectValue/></SelectTrigger>
              <SelectContent>
                <SelectItem value="tally">Tally A4 Style</SelectItem>
                <SelectItem value="simple">Simple GST</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="mt-5">
          <Button data-testid="save-settings-btn" onClick={save} className="bg-indigo-600 hover:bg-indigo-700">Save changes</Button>
        </div>
      </div>
    </div>
  );
}
