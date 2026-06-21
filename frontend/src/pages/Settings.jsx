import React, { useEffect, useState } from "react";
import api, { errMsg } from "@/lib/api";
import { PageHeader } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Building2, Landmark, Smartphone, Receipt, Percent, Palette, Upload, Image as ImageIcon } from "lucide-react";

const SECTIONS = [
  { key: "company", title: "Company", icon: Building2, fields: [
    ["Company Name", "company_name"], ["Brand Name", "brand_name"],
    ["Address", "address", "textarea"],
    ["GST Number", "gst_number"], ["PAN Number", "pan_number"],
    ["Phone", "phone"], ["Email", "email"], ["Website", "website"],
  ]},
  { key: "banking", title: "Banking", icon: Landmark, fields: [
    ["Bank Name", "bank_name"], ["Account Holder", "bank_account_holder"],
    ["Account Number", "bank_account_number"], ["IFSC Code", "ifsc_code"],
    ["Branch Name", "bank_branch"],
  ]},
  { key: "upi", title: "UPI", icon: Smartphone, fields: [
    ["UPI ID", "upi_id"],
  ], images: [["QR Code Image", "qr_code_url"]]},
  { key: "invoice", title: "Invoice", icon: Receipt, fields: [
    ["Invoice Prefix", "invoice_prefix"], ["Purchase Prefix", "purchase_prefix"],
    ["Invoice Footer", "invoice_footer", "textarea"],
  ], images: [["Authorized Signature", "signature_url"]]},
  { key: "tax", title: "Tax", icon: Percent, fields: [
    ["Default GST %", "default_gst", "number"], ["Financial Year", "financial_year"],
    ["Currency", "currency"], ["Currency Symbol", "currency_symbol"],
  ]},
  { key: "branding", title: "Branding", icon: Palette, images: [
    ["Company Logo", "logo_url"], ["Brand Logo", "brand_logo_url"], ["Favicon", "favicon_url"],
  ]},
];

const ImageInput = ({ label, value, onChange, testid }) => {
  const onFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 1024 * 1024) {
      toast.error("File too large. Use a hosted URL for files > 1MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onChange(reader.result);
    reader.readAsDataURL(f);
  };
  return (
    <div>
      <Label className="text-xs text-slate-500">{label}</Label>
      <div className="mt-1 flex items-start gap-3">
        <div className="w-16 h-16 rounded-lg border border-dashed border-slate-300 flex items-center justify-center bg-slate-50 overflow-hidden">
          {value ? <img src={value} alt={label} className="w-full h-full object-contain"/> : <ImageIcon size={18} className="text-slate-300"/>}
        </div>
        <div className="flex-1">
          <Input data-testid={`${testid}-url`} value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder="Paste a URL or upload below" className="h-9 text-xs"/>
          <label className="mt-1 inline-flex items-center gap-1 text-xs text-indigo-600 cursor-pointer hover:text-indigo-700">
            <Upload size={12}/>
            <span>Upload (≤1MB)</span>
            <input data-testid={`${testid}-upload`} type="file" accept="image/*" onChange={onFile} className="hidden"/>
          </label>
          {value && <button onClick={() => onChange("")} className="ml-3 text-xs text-rose-500 hover:underline">Clear</button>}
        </div>
      </div>
    </div>
  );
};

export default function Settings() {
  const [s, setS] = useState(null);
  const [tab, setTab] = useState("company");

  useEffect(() => { api.get("/settings").then((r) => setS(r.data)); }, []);

  const save = async () => {
    try { await api.put("/settings", s); toast.success("Settings saved"); }
    catch (e) { toast.error(errMsg(e)); }
  };

  if (!s) return <div className="text-slate-500">Loading...</div>;

  const upd = (k, v) => setS({ ...s, [k]: v });

  return (
    <div>
      <PageHeader title="Settings" subtitle="Company, banking, UPI, invoice & branding."
        right={<Button data-testid="save-settings-btn" onClick={save} className="bg-gradient-to-r from-indigo-500 to-violet-600 hover:opacity-90">Save changes</Button>}
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="bg-white/70 backdrop-blur border border-slate-200 p-1 rounded-xl mb-5 flex flex-wrap h-auto">
          {SECTIONS.map((sec) => {
            const Icon = sec.icon;
            return (
              <TabsTrigger key={sec.key} value={sec.key} data-testid={`settings-tab-${sec.key}`}
                className="rounded-lg gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500 data-[state=active]:to-violet-600 data-[state=active]:text-white">
                <Icon size={14}/>{sec.title}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {SECTIONS.map((sec) => (
          <TabsContent key={sec.key} value={sec.key}>
            <div className="glass rounded-2xl p-6 max-w-3xl">
              <h3 className="text-base font-semibold mb-4 flex items-center gap-2">
                <sec.icon size={16} className="text-indigo-500"/>{sec.title} Settings
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(sec.fields || []).map(([lab, key, type]) => (
                  <div key={key} className={type === "textarea" ? "md:col-span-2" : ""}>
                    <Label className="text-xs text-slate-500">{lab}</Label>
                    {type === "textarea" ? (
                      <Textarea data-testid={`settings-${key}`} value={s[key] || ""} onChange={(e) => upd(key, e.target.value)} rows={3} className="mt-1"/>
                    ) : (
                      <Input data-testid={`settings-${key}`} type={type || "text"} value={s[key] || ""} onChange={(e) => upd(key, e.target.value)} className="h-10 mt-1"/>
                    )}
                  </div>
                ))}
                {sec.key === "invoice" && (
                  <div className="md:col-span-2">
                    <Label className="text-xs text-slate-500">Default Invoice Template</Label>
                    <Select value={s.invoice_template} onValueChange={(v) => upd("invoice_template", v)}>
                      <SelectTrigger data-testid="settings-invoice_template" className="h-10 mt-1"><SelectValue/></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="tally">Tally A4 Style</SelectItem>
                        <SelectItem value="simple">Simple GST</SelectItem>
                        <SelectItem value="modern">Modern (Premium)</SelectItem>
                        <SelectItem value="marg">Marg ERP Style</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {(sec.images || []).map(([lab, key]) => (
                  <div key={key} className="md:col-span-2">
                    <ImageInput label={lab} value={s[key]} onChange={(v) => upd(key, v)} testid={`settings-${key}`}/>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
