import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AreaChart, Area, BarChart, Bar, ResponsiveContainer,
  XAxis, YAxis, Tooltip, CartesianGrid, Cell,
} from "recharts";
import api, { formatINR } from "@/lib/api";
import {
  IndianRupee, TrendingUp, ShoppingBag, Wallet, Boxes,
  Package, Users, Truck, AlertTriangle, ArrowDownRight,
} from "lucide-react";

const Kpi = ({ icon: Icon, label, value, accent = "indigo", sub, testid }) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
    whileHover={{ y: -2 }}
    data-testid={testid}
    className="glass rounded-2xl p-5"
  >
    <div className="flex items-start justify-between">
      <div>
        <div className="text-[11px] uppercase tracking-[0.16em] text-slate-500">{label}</div>
        <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</div>
        {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
      </div>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-${accent}-50 text-${accent}-600`}>
        <Icon size={18} />
      </div>
    </div>
  </motion.div>
);

export default function Dashboard() {
  const [d, setD] = useState(null);

  useEffect(() => {
    api.get("/dashboard").then((r) => setD(r.data));
  }, []);

  if (!d) return <div className="p-8 text-slate-500">Loading...</div>;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
        <p className="text-slate-500 text-sm mt-1">A quick snapshot of your business today.</p>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Kpi testid="kpi-today-sales" icon={IndianRupee} label="Today's Sales" value={formatINR(d.today_sales)} accent="indigo" />
        <Kpi testid="kpi-today-profit" icon={TrendingUp} label="Today's Profit" value={formatINR(d.today_profit)} accent="emerald" />
        <Kpi testid="kpi-today-purchase" icon={ShoppingBag} label="Today's Purchase" value={formatINR(d.today_purchase)} accent="sky" />
        <Kpi testid="kpi-monthly-revenue" icon={IndianRupee} label="Monthly Revenue" value={formatINR(d.monthly_revenue)} accent="violet" />
        <Kpi testid="kpi-cash-balance" icon={Wallet} label="Cash Balance" value={formatINR(d.cash_balance)} accent="amber" />
        <Kpi testid="kpi-inventory-value" icon={Boxes} label="Inventory Value" value={formatINR(d.inventory_value)} accent="rose" />
        <Kpi testid="kpi-low-stock" icon={AlertTriangle} label="Low Stock" value={d.low_stock_count} sub={`${d.out_of_stock_count} out of stock`} accent="amber" />
        <Kpi testid="kpi-total-products" icon={Package} label="Products" value={d.total_products} sub={`${d.total_customers} customers · ${d.total_suppliers} suppliers`} accent="slate" />
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="glass rounded-2xl p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold">Revenue trend</h2>
              <p className="text-xs text-slate-500">Last 14 days</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={d.trend} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity={0.35}/>
                    <stop offset="100%" stopColor="#6366f1" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.25}/>
                    <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 6" stroke="#e2e8f0" vertical={false}/>
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", background: "rgba(255,255,255,0.95)", backdropFilter: "blur(8px)" }}/>
                <Area dataKey="sales" stroke="#6366f1" fill="url(#g1)" strokeWidth={2} name="Sales"/>
                <Area dataKey="purchase" stroke="#0ea5e9" fill="url(#g2)" strokeWidth={2} name="Purchase"/>
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass rounded-2xl p-6">
          <h2 className="text-lg font-semibold mb-4">Top selling products</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={d.top_products} layout="vertical" margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 6" stroke="#e2e8f0" horizontal={false}/>
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11, fill: "#0f172a" }} axisLine={false} tickLine={false}/>
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0" }}/>
                <Bar dataKey="qty" radius={[0, 8, 8, 0]}>
                  {d.top_products.map((_, i) => (
                    <Cell key={i} fill={["#6366f1","#0ea5e9","#10b981","#f59e0b","#ec4899"][i % 5]}/>
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="glass rounded-2xl p-6">
          <h2 className="text-lg font-semibold mb-3">Low stock alerts</h2>
          {d.low_stock_items.length === 0 ? (
            <p className="text-sm text-slate-500">All good. No items below threshold.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.low_stock_items.map((p) => (
                <li key={p.id} className="py-2.5 flex justify-between text-sm">
                  <span className="text-slate-800">{p.name}</span>
                  <span className="text-amber-700 font-semibold">{p.stock} {p.unit}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="glass rounded-2xl p-6">
          <h2 className="text-lg font-semibold mb-3">Recent sales</h2>
          <ul className="divide-y divide-slate-100">
            {d.recent_sales.map((s) => (
              <li key={s.id} className="py-2.5 flex justify-between text-sm">
                <div>
                  <div className="font-medium text-slate-800">{s.number}</div>
                  <div className="text-xs text-slate-500">{s.party_name}</div>
                </div>
                <div className="text-indigo-700 font-semibold">{formatINR(s.total)}</div>
              </li>
            ))}
          </ul>
        </div>

        <div className="glass rounded-2xl p-6">
          <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <ArrowDownRight size={16} className="text-rose-500"/> Dead stock
          </h2>
          {d.dead_stock.length === 0 ? (
            <p className="text-sm text-slate-500">Everything moves. Nice!</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.dead_stock.map((p, i) => (
                <li key={i} className="py-2.5 flex justify-between text-sm">
                  <span className="text-slate-800">{p.name}</span>
                  <span className="text-slate-500">{p.stock} in stock</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
