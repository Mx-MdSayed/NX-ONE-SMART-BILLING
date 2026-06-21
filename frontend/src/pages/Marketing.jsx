import React, { useEffect, useMemo, useState } from "react";
import api, { errMsg } from "@/lib/api";
import { PageHeader, Pill, EmptyState } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHead, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import {
  Store, Send, MessageCircle, Facebook, Megaphone, Users as UsersIcon,
  Copy, Plus, ExternalLink, Trash2, Share2, BarChart3, Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";

const channelMeta = {
  whatsapp: { label: "WhatsApp", Icon: MessageCircle, color: "from-emerald-500 to-green-600" },
  sms: { label: "SMS", Icon: Send, color: "from-sky-500 to-blue-600" },
  facebook: { label: "Facebook", Icon: Facebook, color: "from-blue-500 to-indigo-600" },
  email: { label: "Email", Icon: Send, color: "from-violet-500 to-purple-600" },
};

const audienceLabels = {
  all: "All customers", retail: "Retail only", wholesale: "Wholesale only",
  birthday: "Today's birthdays", selected: "Selected customers",
};

const QUICK_TEMPLATES = [
  { key: "festival", label: "Festival Greeting", channel: "whatsapp", msg: "🎉 Wishing you and your family a happy festive season from {company}! Visit us for special offers." },
  { key: "reminder", label: "Payment Reminder", channel: "whatsapp", msg: "Hi {name}, this is a gentle reminder of your pending balance. Please clear at your convenience. — {company}" },
  { key: "newarrival", label: "New Arrival", channel: "whatsapp", msg: "New stock arrived at {company}! Visit us to check out the latest items in store." },
  { key: "discount", label: "Discount Offer", channel: "whatsapp", msg: "🔥 Flat 10% OFF this weekend at {company}! Bring this message to claim your discount." },
  { key: "birthday", label: "Birthday Wishes", channel: "whatsapp", msg: "🎂 Happy birthday, {name}! Drop by {company} to claim your birthday surprise." },
];

export default function Marketing() {
  const [tab, setTab] = useState("store");
  const [settings, setSettings] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [analytics, setAnalytics] = useState(null);

  // campaign form
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", channel: "whatsapp", message: "", audience: "all", customer_ids: [] });

  const load = async () => {
    const [s, c, ca, a] = await Promise.all([
      api.get("/settings"), api.get("/customers"),
      api.get("/marketing/campaigns").catch(() => ({ data: [] })),
      api.get("/marketing/analytics").catch(() => ({ data: null })),
    ]);
    setSettings(s.data); setCustomers(c.data); setCampaigns(ca.data); setAnalytics(a.data);
  };
  useEffect(() => { load(); }, []);

  const storeUrl = settings ? `${window.location.origin}/store/${settings.online_store_slug || "shop"}` : "";

  const saveStore = async () => {
    try { await api.put("/settings", settings); toast.success("Store settings saved"); }
    catch (e) { toast.error(errMsg(e)); }
  };

  const copyUrl = () => {
    navigator.clipboard.writeText(storeUrl);
    toast.success("Store URL copied");
  };

  const audienceList = (a, ids) => {
    if (a === "all") return customers;
    if (a === "retail" || a === "wholesale") return customers; // simplification; could be customer_type history
    if (a === "selected") return customers.filter((c) => ids.includes(c.id));
    if (a === "birthday") return [];
    return customers;
  };

  const launchCampaign = async () => {
    if (!form.title || !form.message) return toast.error("Title and message required");
    try {
      const { data } = await api.post("/marketing/campaigns", form);
      // open WhatsApp link for the first recipient as a starter
      const list = audienceList(form.audience, form.customer_ids);
      if (form.channel === "whatsapp" && list.length > 0) {
        const recipient = list[0];
        const text = encodeURIComponent(form.message.replace("{name}", recipient.name || "").replace("{company}", settings?.company_name || ""));
        const phone = (recipient.phone || "").replace(/\D/g, "");
        if (phone) window.open(`https://wa.me/${phone}?text=${text}`, "_blank");
      } else if (form.channel === "sms" && list.length > 0) {
        const phone = (list[0].phone || "").replace(/\D/g, "");
        if (phone) window.open(`sms:${phone}?body=${encodeURIComponent(form.message)}`, "_blank");
      } else if (form.channel === "facebook") {
        const text = encodeURIComponent(form.message);
        window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(storeUrl)}&quote=${text}`, "_blank");
      }
      await api.post(`/marketing/campaigns/${data.id}/send?count=${list.length}`);
      toast.success(`Campaign launched · ${list.length} recipient${list.length === 1 ? "" : "s"}`);
      setOpen(false); setForm({ title: "", channel: "whatsapp", message: "", audience: "all", customer_ids: [] });
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const delCampaign = async (id) => {
    if (!confirm("Delete this campaign?")) return;
    await api.delete(`/marketing/campaigns/${id}`);
    load();
  };

  if (!settings) return <div className="text-slate-500">Loading...</div>;

  return (
    <div>
      <PageHeader title="Marketing & Growth"
        subtitle="Sell more, faster — online store, WhatsApp blasts, customer insights."
        right={<Button data-testid="new-campaign-btn" onClick={() => setOpen(true)} className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-90"><Plus size={16} className="mr-1"/>New Campaign</Button>}
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="bg-white/70 backdrop-blur border border-slate-200 p-1 rounded-xl mb-5 flex-wrap h-auto">
          <TabsTrigger value="store" data-testid="mkt-tab-store" className="rounded-lg gap-1 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-teal-600 data-[state=active]:text-white"><Store size={14}/>Online Store</TabsTrigger>
          <TabsTrigger value="whatsapp" data-testid="mkt-tab-whatsapp" className="rounded-lg gap-1 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-teal-600 data-[state=active]:text-white"><MessageCircle size={14}/>WhatsApp</TabsTrigger>
          <TabsTrigger value="facebook" data-testid="mkt-tab-facebook" className="rounded-lg gap-1 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-teal-600 data-[state=active]:text-white"><Facebook size={14}/>Facebook</TabsTrigger>
          <TabsTrigger value="promo" data-testid="mkt-tab-promo" className="rounded-lg gap-1 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-teal-600 data-[state=active]:text-white"><Megaphone size={14}/>Promotions</TabsTrigger>
          <TabsTrigger value="analytics" data-testid="mkt-tab-analytics" className="rounded-lg gap-1 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-teal-600 data-[state=active]:text-white"><BarChart3 size={14}/>Analytics</TabsTrigger>
        </TabsList>

        {/* ---------- Online Store ---------- */}
        <TabsContent value="store">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="glass rounded-2xl p-6 lg:col-span-2">
              <h3 className="text-base font-semibold mb-3 flex items-center gap-2"><Store size={16} className="text-emerald-500"/>Online Store</h3>
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Label className="text-xs uppercase tracking-wider text-slate-500 min-w-[100px]">Enabled</Label>
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input data-testid="store-enabled" type="checkbox" checked={!!settings.online_store_enabled} onChange={(e) => setSettings({ ...settings, online_store_enabled: e.target.checked })} className="accent-emerald-600"/>
                    Publish products to a public catalog
                  </label>
                </div>
                <div>
                  <Label className="text-xs text-slate-500">Store Slug (URL path)</Label>
                  <Input data-testid="store-slug" value={settings.online_store_slug || ""} onChange={(e) => setSettings({ ...settings, online_store_slug: e.target.value.replace(/[^a-z0-9-]/gi, "").toLowerCase() })} className="h-10 mt-1 font-mono" placeholder="my-shop"/>
                </div>
                <div>
                  <Label className="text-xs text-slate-500">Store Tagline</Label>
                  <Input value={settings.online_store_tagline || ""} onChange={(e) => setSettings({ ...settings, online_store_tagline: e.target.value })} className="h-10 mt-1" placeholder="Fresh stock daily · Free delivery above ₹500"/>
                </div>
                <div>
                  <Label className="text-xs text-slate-500">WhatsApp Order Number</Label>
                  <Input value={settings.whatsapp_number || ""} onChange={(e) => setSettings({ ...settings, whatsapp_number: e.target.value })} className="h-10 mt-1" placeholder="+91 9876543210"/>
                </div>
                <Button data-testid="store-save-btn" onClick={saveStore} className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-90">Save Store Settings</Button>
              </div>
            </div>
            <div className="glass rounded-2xl p-6">
              <h3 className="text-base font-semibold mb-3">Share your store</h3>
              {settings.online_store_enabled ? (
                <>
                  <div className="text-xs uppercase tracking-wider text-slate-500 mb-1">Public URL</div>
                  <div className="font-mono text-xs bg-slate-100 rounded-lg p-2 break-all">{storeUrl}</div>
                  <div className="grid grid-cols-2 gap-2 mt-3">
                    <Button onClick={copyUrl} variant="outline"><Copy size={14} className="mr-1"/>Copy</Button>
                    <Button onClick={() => window.open(storeUrl, "_blank")} className="bg-indigo-600 hover:bg-indigo-700"><ExternalLink size={14} className="mr-1"/>Visit</Button>
                  </div>
                  <Button data-testid="share-wa-store" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`Visit our online shop: ${storeUrl}`)}`, "_blank")} className="w-full mt-2 bg-emerald-600 hover:bg-emerald-700"><MessageCircle size={14} className="mr-1"/>Share on WhatsApp</Button>
                  <Button onClick={() => window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(storeUrl)}`, "_blank")} className="w-full mt-2 bg-blue-600 hover:bg-blue-700"><Facebook size={14} className="mr-1"/>Share on Facebook</Button>
                </>
              ) : (
                <p className="text-sm text-slate-500">Enable the online store to generate a shareable link.</p>
              )}
            </div>
          </div>
        </TabsContent>

        {/* ---------- WhatsApp ---------- */}
        <TabsContent value="whatsapp">
          <TemplatesGrid channel="whatsapp" onPick={(t) => { setForm({ title: t.label, channel: "whatsapp", message: t.msg, audience: "all", customer_ids: [] }); setOpen(true); }}/>
          <CampaignList campaigns={campaigns.filter((c) => c.channel === "whatsapp")} onDelete={delCampaign}/>
        </TabsContent>

        {/* ---------- Facebook ---------- */}
        <TabsContent value="facebook">
          <div className="glass rounded-2xl p-6 mb-5">
            <h3 className="text-base font-semibold mb-1">Facebook campaigns</h3>
            <p className="text-sm text-slate-500 mb-4">Generate a shareable post or poster for Facebook in one click.</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { title: "Festive Offer", body: "Big festive savings! Visit us today.", grad: "from-rose-500 to-fuchsia-600" },
                { title: "New Arrivals", body: "Fresh stock just landed at our store!", grad: "from-sky-500 to-indigo-600" },
                { title: "Weekend Sale", body: "Save up to 30% this weekend only.", grad: "from-amber-500 to-orange-600" },
              ].map((p) => (
                <motion.div key={p.title} whileHover={{ y: -3 }} className={`relative rounded-2xl p-6 text-white bg-gradient-to-br ${p.grad} shadow-md`}>
                  <Sparkles className="absolute top-3 right-3 opacity-30" size={28}/>
                  <div className="text-xs uppercase tracking-widest opacity-80">{settings.brand_name || settings.company_name}</div>
                  <h4 className="text-2xl font-bold mt-2">{p.title}</h4>
                  <p className="text-sm mt-1 opacity-90">{p.body}</p>
                  <Button onClick={() => window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(storeUrl)}&quote=${encodeURIComponent(`${p.title} · ${p.body}`)}`, "_blank")} className="mt-4 bg-white/20 hover:bg-white/30 backdrop-blur"><Share2 size={14} className="mr-1"/>Post to Facebook</Button>
                </motion.div>
              ))}
            </div>
          </div>
          <CampaignList campaigns={campaigns.filter((c) => c.channel === "facebook")} onDelete={delCampaign}/>
        </TabsContent>

        {/* ---------- Promotions ---------- */}
        <TabsContent value="promo">
          <TemplatesGrid channel="whatsapp" onPick={(t) => { setForm({ title: t.label, channel: "whatsapp", message: t.msg, audience: "all", customer_ids: [] }); setOpen(true); }}/>
          <div className="glass rounded-2xl p-6">
            <h3 className="text-base font-semibold mb-3">Coupon ideas</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {["FLAT10", "WELCOME20", "FESTIVE15", "LOYAL25"].map((c) => (
                <div key={c} className="rounded-xl border-2 border-dashed border-indigo-300 p-4 text-center bg-indigo-50/40">
                  <div className="text-[10px] uppercase tracking-widest text-indigo-500">Coupon</div>
                  <div className="font-mono text-lg font-bold text-indigo-700 mt-1">{c}</div>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* ---------- Analytics ---------- */}
        <TabsContent value="analytics">
          {analytics ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <StatCard label="Total Customers" value={analytics.total_customers} grad="from-indigo-500 to-violet-600" icon={UsersIcon}/>
                <StatCard label="Repeat Customers" value={analytics.repeat_count} grad="from-emerald-500 to-teal-600" icon={UsersIcon}/>
                <StatCard label="New (30 days)" value={analytics.new_count} grad="from-rose-500 to-pink-600" icon={Sparkles}/>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <ListCard title="Top customers" items={analytics.top_customers} renderRight={(c) => `₹ ${Math.round(c.total).toLocaleString("en-IN")}`}/>
                <ListCard title="Most active" items={analytics.most_active} renderRight={(c) => `${c.bills} bills`}/>
              </div>
            </div>
          ) : <p className="text-sm text-slate-500">Loading...</p>}
        </TabsContent>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>New campaign</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label className="text-xs text-slate-500">Title</Label><Input data-testid="campaign-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="h-10 mt-1"/></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-slate-500">Channel</Label>
                <Select value={form.channel} onValueChange={(v) => setForm({ ...form, channel: v })}>
                  <SelectTrigger className="h-10 mt-1"><SelectValue/></SelectTrigger>
                  <SelectContent>
                    {Object.entries(channelMeta).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-slate-500">Audience</Label>
                <Select value={form.audience} onValueChange={(v) => setForm({ ...form, audience: v })}>
                  <SelectTrigger className="h-10 mt-1"><SelectValue/></SelectTrigger>
                  <SelectContent>
                    {Object.entries(audienceLabels).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div><Label className="text-xs text-slate-500">Message <span className="text-slate-400 text-[10px]">supports {"{name}"} {"{company}"}</span></Label><Textarea data-testid="campaign-message" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} rows={4} className="mt-1"/></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-testid="launch-campaign-btn" onClick={launchCampaign} className="bg-gradient-to-r from-emerald-500 to-teal-600">Launch</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const StatCard = ({ label, value, grad, icon: Icon }) => (
  <motion.div whileHover={{ y: -2 }} className="relative glass rounded-2xl p-5 overflow-hidden">
    <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${grad}`}/>
    <div className="flex items-start justify-between">
      <div>
        <div className="text-[11px] uppercase tracking-[0.16em] text-slate-500">{label}</div>
        <div className="mt-2 text-2xl font-semibold text-slate-900">{value}</div>
      </div>
      <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${grad} text-white flex items-center justify-center shadow-md`}>
        <Icon size={18}/>
      </div>
    </div>
  </motion.div>
);

const ListCard = ({ title, items, renderRight }) => (
  <div className="glass rounded-2xl p-6">
    <h2 className="text-lg font-semibold mb-3">{title}</h2>
    {(items || []).length === 0 ? <p className="text-sm text-slate-500">No data.</p> :
      <ul className="divide-y divide-slate-100">
        {items.map((c, i) => (
          <li key={i} className="py-2.5 flex justify-between text-sm">
            <span className="text-slate-800 truncate">{c.name}</span>
            <span className="text-slate-500 text-xs whitespace-nowrap">{renderRight(c)}</span>
          </li>
        ))}
      </ul>
    }
  </div>
);

const TemplatesGrid = ({ onPick }) => (
  <div className="glass rounded-2xl p-6 mb-5">
    <h3 className="text-base font-semibold mb-3">Quick templates</h3>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {QUICK_TEMPLATES.map((t) => (
        <button key={t.key} onClick={() => onPick(t)} data-testid={`tpl-${t.key}`} className="text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-emerald-300 hover:shadow-sm transition-all">
          <div className="text-sm font-semibold">{t.label}</div>
          <div className="text-xs text-slate-500 mt-1 line-clamp-3">{t.msg}</div>
        </button>
      ))}
    </div>
  </div>
);

const CampaignList = ({ campaigns, onDelete }) => (
  <div className="glass rounded-2xl overflow-hidden">
    {(campaigns || []).length === 0 ? <EmptyState title="No campaigns yet" subtitle="Launch your first campaign to reach customers." /> :
      <Table>
        <TableHeader><TableRow className="bg-slate-50/80">
          <TableHead>Title</TableHead><TableHead>Channel</TableHead><TableHead>Audience</TableHead>
          <TableHead>Sent</TableHead><TableHead>Date</TableHead><TableHead className="text-right">Actions</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {campaigns.map((c) => {
            const meta = channelMeta[c.channel] || channelMeta.whatsapp;
            return (
              <TableRow key={c.id}>
                <TableCell className="font-medium">{c.title}</TableCell>
                <TableCell><Pill tone="emerald">{meta.label}</Pill></TableCell>
                <TableCell className="text-xs">{audienceLabels[c.audience] || c.audience}</TableCell>
                <TableCell className="text-sm">{c.sent_count}</TableCell>
                <TableCell className="text-xs">{c.created_at?.slice(0,10)}</TableCell>
                <TableCell className="text-right">
                  <Button size="icon" variant="ghost" onClick={() => onDelete(c.id)} className="text-rose-600"><Trash2 size={14}/></Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    }
  </div>
);
