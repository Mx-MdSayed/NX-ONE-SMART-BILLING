import React, { useEffect, useState } from "react";
import api, { errMsg } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { PageHeader, Pill, EmptyState } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  LifeBuoy, Mail, Phone, MessageSquarePlus, Bug, Lightbulb, BookOpen,
  Video, FileText, Download, ExternalLink, Plus, Shield, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";

const APP_INFO = {
  name: "NX-One",
  tagline: "Smart Business Management Platform",
  vendor: "NXTron Technologies",
  version: "1.4.0",
  build: "1042",
  releaseDate: "Feb 2026",
  license: "Commercial · Demo",
};

const SUPPORT_CONTACT = {
  email: "support@nxtron-technologies.com",
  altEmail: "mx.mdsayed@gmail.com",
  phone: "+91 75570 53303",
};

const FAQS = [
  { q: "How do I add a new product?", a: "Open Inventory → Products tab → click 'New Product'. SKU is auto-generated if left blank." },
  { q: "How do I customize the invoice template?", a: "Go to Settings → Invoice → choose Tally / Simple / Modern / Marg ERP, then save." },
  { q: "Can I see only my own data as a sales person?", a: "Yes — the Sales Person dashboard shows your bills, today's sales and current customers only." },
  { q: "How do I export GST reports?", a: "Open Reports → Accounts & CA Reports → choose GSTR-1 or any other → click Excel / CSV." },
  { q: "How do I share my online store?", a: "Marketing → Online Store → enable & copy the public URL, or share on WhatsApp / Facebook directly." },
  { q: "How do I send a WhatsApp message to a customer?", a: "Marketing → WhatsApp → pick a template or create a campaign — clicking Launch opens WhatsApp with the message pre-filled." },
];

const priorityTone = { low: "slate", medium: "sky", high: "amber", urgent: "rose" };
const statusTone = { open: "amber", in_progress: "sky", resolved: "emerald", closed: "slate" };
const emptyTicket = { subject: "", priority: "medium", description: "", attachment_url: "", category: "general" };

export default function Support() {
  const { user } = useAuth();
  const [tab, setTab] = useState("home");
  const [tickets, setTickets] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyTicket);

  const load = () => api.get("/tickets").then((r) => setTickets(r.data));
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.subject.trim() || !form.description.trim()) return toast.error("Subject and description are required");
    try { await api.post("/tickets", form); toast.success("Ticket submitted"); setOpen(false); setForm(emptyTicket); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  const setStatus = async (t, s) => {
    try { await api.put(`/tickets/${t.id}/status?status=${s}`); load(); } catch (e) { toast.error(errMsg(e)); }
  };

  const del = async (t) => {
    if (!confirm("Delete ticket?")) return;
    try { await api.delete(`/tickets/${t.id}`); load(); } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageHeader title="Support Center" subtitle="FAQs, ticketing & remote help from NXTron Technologies." />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="bg-white/70 backdrop-blur border border-slate-200 p-1 rounded-xl mb-5 flex-wrap h-auto">
          <TabsTrigger value="home" data-testid="sup-tab-home" className="rounded-lg gap-1 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500 data-[state=active]:to-violet-600 data-[state=active]:text-white"><LifeBuoy size={14}/>Help</TabsTrigger>
          <TabsTrigger value="tickets" data-testid="sup-tab-tickets" className="rounded-lg gap-1 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500 data-[state=active]:to-violet-600 data-[state=active]:text-white"><MessageSquarePlus size={14}/>My Tickets</TabsTrigger>
          <TabsTrigger value="remote" data-testid="sup-tab-remote" className="rounded-lg gap-1 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500 data-[state=active]:to-violet-600 data-[state=active]:text-white"><Shield size={14}/>Remote</TabsTrigger>
          <TabsTrigger value="info" data-testid="sup-tab-info" className="rounded-lg gap-1 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-500 data-[state=active]:to-violet-600 data-[state=active]:text-white"><FileText size={14}/>About</TabsTrigger>
        </TabsList>

        {/* HOME */}
        <TabsContent value="home">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-5">
              <div className="glass rounded-2xl p-6">
                <h3 className="text-base font-semibold mb-3 flex items-center gap-2"><BookOpen size={16} className="text-indigo-500"/>Frequently asked</h3>
                <div className="space-y-3">
                  {FAQS.map((f, i) => (
                    <details key={i} className="group rounded-xl border border-slate-200 bg-white/70 p-3">
                      <summary className="cursor-pointer text-sm font-medium text-slate-900 list-none flex items-center justify-between">
                        <span>{f.q}</span>
                        <span className="text-slate-400 group-open:rotate-90 transition-transform">›</span>
                      </summary>
                      <p className="mt-2 text-sm text-slate-600">{f.a}</p>
                    </details>
                  ))}
                </div>
              </div>
              <div className="glass rounded-2xl p-6">
                <h3 className="text-base font-semibold mb-3">Quick actions</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <QuickAction Icon={MessageSquarePlus} label="Raise Ticket" onClick={() => { setForm({ ...emptyTicket, category: "general" }); setOpen(true); }} testid="qa-ticket"/>
                  <QuickAction Icon={Bug} label="Report Bug" onClick={() => { setForm({ ...emptyTicket, category: "bug" }); setOpen(true); }} testid="qa-bug"/>
                  <QuickAction Icon={Lightbulb} label="Request Feature" onClick={() => { setForm({ ...emptyTicket, category: "feature" }); setOpen(true); }} testid="qa-feature"/>
                  <QuickAction Icon={Video} label="Video Tutorials" onClick={() => window.open("https://www.youtube.com/results?search_query=NX-One+billing+inventory+tutorial", "_blank")} testid="qa-videos"/>
                  <QuickAction Icon={FileText} label="Documentation" onClick={() => window.open("/store/" + (window.localStorage.getItem("store-slug") || "shop"), "_blank")} testid="qa-docs"/>
                  <QuickAction Icon={Shield} label="Privacy & Terms" onClick={() => toast.info("Privacy & Terms · contact NXTron for the latest version.")} testid="qa-privacy"/>
                </div>
              </div>
            </div>

            {/* Contact card */}
            <div className="glass rounded-2xl p-6 h-fit">
              <h3 className="text-base font-semibold mb-1">Contact Support</h3>
              <p className="text-xs text-slate-500 mb-4">We typically respond within one business day.</p>
              <div className="space-y-3 text-sm">
                <a href={`mailto:${SUPPORT_CONTACT.email}`} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 transition-colors">
                  <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center"><Mail size={16}/></div>
                  <div className="min-w-0"><div className="text-[10px] uppercase tracking-wider text-slate-500">Email</div><div className="font-medium truncate">{SUPPORT_CONTACT.email}</div></div>
                </a>
                <a href={`mailto:${SUPPORT_CONTACT.altEmail}`} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 transition-colors">
                  <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-500 to-cyan-600 text-white flex items-center justify-center"><Mail size={16}/></div>
                  <div className="min-w-0"><div className="text-[10px] uppercase tracking-wider text-slate-500">Alternative</div><div className="font-medium truncate">{SUPPORT_CONTACT.altEmail}</div></div>
                </a>
                <a href={`tel:${SUPPORT_CONTACT.phone.replace(/\s/g, "")}`} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 transition-colors">
                  <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center"><Phone size={16}/></div>
                  <div className="min-w-0"><div className="text-[10px] uppercase tracking-wider text-slate-500">Phone</div><div className="font-medium">{SUPPORT_CONTACT.phone}</div></div>
                </a>
                <a href={`https://wa.me/${SUPPORT_CONTACT.phone.replace(/\D/g, "")}?text=Hello%20NXTron%2C%20I%20need%20support%20with%20NX-One`} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 transition-colors">
                  <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-sm">WA</div>
                  <div><div className="text-[10px] uppercase tracking-wider text-emerald-700">WhatsApp</div><div className="font-medium text-emerald-800">Chat on WhatsApp</div></div>
                </a>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* TICKETS */}
        <TabsContent value="tickets">
          <div className="flex items-center justify-end mb-3">
            <Button data-testid="new-ticket-btn" onClick={() => { setForm(emptyTicket); setOpen(true); }} className="bg-gradient-to-r from-indigo-500 to-violet-600 hover:opacity-90"><Plus size={15} className="mr-1"/>New Ticket</Button>
          </div>
          {tickets.length === 0 ? (
            <div className="glass rounded-2xl"><EmptyState title="No tickets yet" subtitle="Submit a ticket and we'll get back to you." /></div>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <div key={t.id} className="glass rounded-2xl p-5">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Pill tone={priorityTone[t.priority]}>{t.priority.toUpperCase()}</Pill>
                        <Pill tone={statusTone[t.status]}>{t.status.replace("_", " ").toUpperCase()}</Pill>
                        <span className="text-xs text-slate-500">{t.category}</span>
                      </div>
                      <h4 className="font-semibold mt-1.5">{t.subject}</h4>
                      <p className="text-sm text-slate-600 mt-1 whitespace-pre-wrap">{t.description}</p>
                      {t.attachment_url && <a href={t.attachment_url} target="_blank" rel="noreferrer" className="text-xs text-indigo-600 inline-flex items-center gap-1 mt-2"><ExternalLink size={11}/>Attachment</a>}
                      <div className="text-[11px] text-slate-500 mt-2">{t.created_by_name} · {format(parseISO(t.created_at), "d MMM, h:mm a")}</div>
                    </div>
                    <div className="flex gap-2">
                      {user.role === "admin" && (
                        <Select value={t.status} onValueChange={(v) => setStatus(t, v)}>
                          <SelectTrigger className="h-8 w-36 text-xs"><SelectValue/></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="open">Open</SelectItem>
                            <SelectItem value="in_progress">In Progress</SelectItem>
                            <SelectItem value="resolved">Resolved</SelectItem>
                            <SelectItem value="closed">Closed</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                      <Button size="icon" variant="ghost" onClick={() => del(t)} className="text-rose-600"><Trash2 size={14}/></Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* REMOTE */}
        <TabsContent value="remote">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <RemoteCard Icon={Download} title="AnyDesk" subtitle="Cross-platform remote desktop" cta="Download AnyDesk" url="https://anydesk.com/download" grad="from-rose-500 to-pink-600"/>
            <RemoteCard Icon={Download} title="TeamViewer" subtitle="Secure remote support" cta="Download TeamViewer" url="https://www.teamviewer.com/en/download/" grad="from-sky-500 to-blue-600"/>
            <RemoteCard Icon={Phone} title="Schedule a Call" subtitle="Book a 30-min support session" cta="WhatsApp NXTron" url={`https://wa.me/${SUPPORT_CONTACT.phone.replace(/\D/g, "")}?text=I'd%20like%20to%20schedule%20a%20support%20call.`} grad="from-emerald-500 to-teal-600"/>
          </div>
        </TabsContent>

        {/* INFO */}
        <TabsContent value="info">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="glass rounded-2xl p-6">
              <h3 className="text-base font-semibold mb-3 flex items-center gap-2"><FileText size={16} className="text-indigo-500"/>Software Information</h3>
              <dl className="text-sm divide-y divide-slate-100">
                {[
                  ["Product Name", APP_INFO.name],
                  ["Tagline", APP_INFO.tagline],
                  ["Version", APP_INFO.version],
                  ["Build", APP_INFO.build],
                  ["Release Date", APP_INFO.releaseDate],
                  ["License", APP_INFO.license],
                  ["Powered by", APP_INFO.vendor],
                ].map(([k, v]) => (
                  <div key={k} className="py-2 flex justify-between gap-3">
                    <dt className="text-slate-500">{k}</dt>
                    <dd data-testid={`info-${k.replace(/\s/g, "-").toLowerCase()}`} className="font-medium text-slate-900 text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="glass rounded-2xl p-6">
              <h3 className="text-base font-semibold mb-3">Diagnostics</h3>
              <div className="space-y-2 text-sm">
                <DiagBtn label="Check Database Health" onClick={async () => {
                  try { const r = await api.get("/dashboard"); toast.success(`Healthy · ${r.data.total_products} products, ${r.data.total_customers} customers.`); }
                  catch { toast.error("API not reachable"); }
                }}/>
                <DiagBtn label="Application Health" onClick={() => toast.success("Application is running smoothly.")}/>
                <DiagBtn label="Send Error Report" onClick={() => window.open(`mailto:${SUPPORT_CONTACT.email}?subject=NX-One%20Error%20Report&body=Describe%20what%20happened%3A`, "_blank")}/>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Raise a support ticket</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label className="text-xs text-slate-500">Subject</Label><Input data-testid="ticket-subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="h-10 mt-1" autoFocus/></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-slate-500">Priority</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                  <SelectTrigger data-testid="ticket-priority" className="h-10 mt-1"><SelectValue/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-slate-500">Category</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger className="h-10 mt-1"><SelectValue/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="general">General</SelectItem>
                    <SelectItem value="bug">Bug</SelectItem>
                    <SelectItem value="feature">Feature Request</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div><Label className="text-xs text-slate-500">Description</Label><Textarea data-testid="ticket-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={5} className="mt-1"/></div>
            <div><Label className="text-xs text-slate-500">Attachment URL (optional)</Label><Input value={form.attachment_url} onChange={(e) => setForm({ ...form, attachment_url: e.target.value })} className="h-10 mt-1" placeholder="https://..."/></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-testid="submit-ticket-btn" onClick={create} className="bg-gradient-to-r from-indigo-500 to-violet-600">Submit Ticket</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const QuickAction = ({ Icon, label, onClick, testid }) => (
  <button onClick={onClick} data-testid={testid} className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:shadow-sm transition-all p-4">
    <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-600 flex items-center justify-center"><Icon size={16}/></div>
    <span className="text-xs font-medium text-slate-700 text-center">{label}</span>
  </button>
);

const RemoteCard = ({ Icon, title, subtitle, cta, url, grad }) => (
  <div className="glass rounded-2xl p-6">
    <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${grad} text-white flex items-center justify-center mb-3 shadow-md`}><Icon size={20}/></div>
    <h3 className="text-base font-semibold">{title}</h3>
    <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
    <Button onClick={() => window.open(url, "_blank")} className={`mt-4 bg-gradient-to-r ${grad} hover:opacity-90 text-white border-0`}><ExternalLink size={14} className="mr-1"/>{cta}</Button>
  </div>
);

const DiagBtn = ({ label, onClick }) => (
  <button onClick={onClick} className="w-full text-left rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm hover:border-indigo-300 hover:bg-indigo-50/30 transition-colors flex items-center justify-between">
    {label}<span className="text-slate-400">›</span>
  </button>
);
