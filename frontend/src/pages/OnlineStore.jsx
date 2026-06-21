import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatINR, API } from "@/lib/api";
import { Search, ShoppingCart, MessageCircle, Sparkles, Phone, Mail, MapPin } from "lucide-react";

export default function OnlineStore() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [cart, setCart] = useState([]);

  useEffect(() => {
    axios.get(`${API}/store/${slug}`).then((r) => setData(r.data)).catch(() => setData({ error: true }));
  }, [slug]);

  const filtered = useMemo(() => {
    if (!data?.products) return [];
    return data.products.filter((p) =>
      (cat === "all" || p.category_id === cat) &&
      (!q || p.name.toLowerCase().includes(q.toLowerCase()))
    );
  }, [data, cat, q]);

  const cartTotal = cart.reduce((a, c) => a + c.qty * c.selling_price, 0);

  if (!data) return <div className="min-h-screen flex items-center justify-center text-slate-500">Loading...</div>;
  if (data.error) return <div className="min-h-screen flex items-center justify-center text-slate-500">Store not found.</div>;

  const s = data.settings;
  const brand = s.brand_name || s.company_name;

  const orderViaWA = () => {
    const phone = (s.whatsapp_number || "").replace(/\D/g, "");
    if (!phone) return alert("WhatsApp number not configured.");
    const lines = cart.map((c) => `• ${c.name} × ${c.qty} = ${formatINR(c.qty * c.selling_price)}`).join("%0A");
    const msg = `Hi ${brand},%0AI'd like to order:%0A${lines}%0A%0ATotal: ${formatINR(cartTotal)}`;
    window.open(`https://wa.me/${phone}?text=${msg}`, "_blank");
  };

  const enquire = (p) => {
    const phone = (s.whatsapp_number || "").replace(/\D/g, "");
    if (!phone) return alert("WhatsApp number not configured.");
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(`Hi, I'm interested in ${p.name} priced at ${formatINR(p.selling_price)}.`)}`, "_blank");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-rose-50">
      <header className="bg-white/80 backdrop-blur border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-3">
          {s.logo_url ? <img src={s.logo_url} alt="logo" className="h-10 w-10 object-contain"/> : <Sparkles className="text-indigo-500" size={26}/>}
          <div className="flex-1 min-w-0">
            <div className="text-xs uppercase tracking-widest text-indigo-600">{brand}</div>
            <div className="text-sm font-semibold text-slate-900 truncate">{s.online_store_tagline || s.company_name}</div>
          </div>
          {cart.length > 0 && (
            <Button onClick={orderViaWA} data-testid="store-checkout" className="bg-emerald-600 hover:bg-emerald-700 gap-2"><MessageCircle size={16}/>Order on WhatsApp · {formatINR(cartTotal)}</Button>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Hero */}
        <div className="mb-8 text-center">
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-slate-900">Shop with {brand}</h1>
          <p className="text-slate-600 mt-2 max-w-xl mx-auto">{s.online_store_tagline || "Browse products and order via WhatsApp in seconds."}</p>
        </div>

        {/* Search + categories */}
        <div className="mb-6 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
            <Input data-testid="store-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products..." className="pl-9 h-11 bg-white/90"/>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setCat("all")} className={`px-3 py-2 rounded-full text-xs font-medium border transition-all ${cat === "all" ? "bg-indigo-600 text-white border-indigo-600" : "bg-white border-slate-200 text-slate-600 hover:border-indigo-300"}`}>All</button>
            {data.categories.map((c) => (
              <button key={c.id} onClick={() => setCat(c.id)} data-testid={`store-cat-${c.id}`} className={`px-3 py-2 rounded-full text-xs font-medium border transition-all ${cat === c.id ? "bg-indigo-600 text-white border-indigo-600" : "bg-white border-slate-200 text-slate-600 hover:border-indigo-300"}`}>{c.name}</button>
            ))}
          </div>
        </div>

        {/* Products */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {filtered.map((p) => (
            <div key={p.id} data-testid={`store-product-${p.id}`} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className="aspect-square bg-gradient-to-br from-slate-100 to-slate-50 flex items-center justify-center overflow-hidden">
                {p.image_url ? <img src={p.image_url} alt={p.name} className="w-full h-full object-cover"/> :
                  <div className="text-slate-300 text-4xl">{p.name[0]}</div>}
              </div>
              <div className="p-3">
                <div className="text-sm font-semibold text-slate-900 line-clamp-2 min-h-[2.5rem]">{p.name}</div>
                <div className="text-[10px] text-slate-500 mt-0.5">{p.unit} · {p.stock > 0 ? <span className="text-emerald-600">In Stock</span> : <span className="text-rose-600">Out</span>}</div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-indigo-700 font-bold">{formatINR(p.selling_price)}</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button size="sm" variant="outline" onClick={() => enquire(p)} className="h-8 text-xs"><MessageCircle size={12} className="mr-1"/>Enquire</Button>
                  <Button size="sm" onClick={() => setCart((c) => c.find((x) => x.id === p.id) ? c.map((x) => x.id === p.id ? { ...x, qty: x.qty + 1 } : x) : [...c, { ...p, qty: 1 }])} disabled={p.stock <= 0} className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700"><ShoppingCart size={12} className="mr-1"/>Add</Button>
                </div>
              </div>
            </div>
          ))}
          {filtered.length === 0 && <div className="col-span-full text-center text-slate-500 py-12">No products found.</div>}
        </div>

        {/* Sticky cart preview */}
        {cart.length > 0 && (
          <div className="fixed bottom-4 inset-x-4 md:left-auto md:right-4 md:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 p-4 z-30">
            <div className="text-sm font-semibold mb-2">Your cart ({cart.length})</div>
            <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
              {cart.map((c) => (
                <div key={c.id} className="py-1.5 flex justify-between text-sm">
                  <span className="truncate">{c.name} × {c.qty}</span>
                  <span className="font-medium">{formatINR(c.qty * c.selling_price)}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-between font-semibold mt-2 pt-2 border-t">
              <span>Total</span><span className="text-indigo-700">{formatINR(cartTotal)}</span>
            </div>
            <Button onClick={orderViaWA} className="w-full mt-3 bg-emerald-600 hover:bg-emerald-700"><MessageCircle size={15} className="mr-1"/>Order on WhatsApp</Button>
          </div>
        )}
      </main>

      <footer className="mt-12 bg-slate-900 text-white py-8">
        <div className="max-w-6xl mx-auto px-4 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <div className="text-lg font-semibold">{brand}</div>
            <p className="text-sm text-slate-300 mt-1">{s.online_store_tagline || "Quality products. Fast delivery."}</p>
          </div>
          <div className="text-sm space-y-1.5">
            {s.address && <div className="flex items-center gap-2"><MapPin size={13}/>{s.address}</div>}
            {s.phone && <div className="flex items-center gap-2"><Phone size={13}/>{s.phone}</div>}
            {s.email && <div className="flex items-center gap-2"><Mail size={13}/>{s.email}</div>}
          </div>
          <div className="text-xs text-slate-400 md:text-right">
            <div>Built with <span className="text-indigo-300 font-semibold">NX-One</span></div>
            <div className="mt-0.5">Powered by NXTron Technologies</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
