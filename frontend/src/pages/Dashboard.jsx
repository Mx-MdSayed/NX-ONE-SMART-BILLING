import React, { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import {
  AreaChart, Area, BarChart, Bar, ResponsiveContainer,
  XAxis, YAxis, Tooltip, CartesianGrid, Cell,
} from "recharts";
import api, { formatINR } from "@/lib/api";
import { PageHeader } from "@/components/Shared";
import DateRangePicker from "@/components/DateRangePicker";
import { Button } from "@/components/ui/button";
import {
  IndianRupee, ShoppingBag, Wallet, Boxes, Package, AlertTriangle,
  ArrowDownRight, Eye, EyeOff, TrendingUp, TrendingDown, Zap, Snowflake,
} from "lucide-react";
import { format } from "date-fns";

const Kpi = ({ icon: Icon, label, value, gradient = "from-indigo-500 to-violet-600", sub, testid, hidden }) => (
  <motion.div
    initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
    whileHover={{ y: -3, scale: 1.01 }}
    transition={{ type: "spring", stiffness: 280, damping: 22 }}
    data-testid={testid}
    className="relative overflow-hidden glass rounded-2xl p-5"
  >
    <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${gradient}`} />
    <div className="flex items-start justify-between">
      <div className="min-w-0">
        <div className="text-[11px] uppercase tracking-[0.16em] text-slate-500">{label}</div>
        <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 truncate">
          {hidden ? "₹ ••••••" : value}
        </div>
        {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
      </div>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br ${gradient} text-white shadow-md`}>
        <Icon size={18} />
      </div>
    </div>
  </motion.div>
);

const todayDefault = () => {
  const t = new Date();
  const start = new Date(t); start.setDate(t.getDate() - 29);
  return { from: format(start, "yyyy-MM-dd"), to: format(t, "yyyy-MM-dd") };
};

export default function Dashboard() {
  const [d, setD] = useState(null);
  const [range, setRange] = useState(todayDefault);
  const [hide, setHide] = useState(false);

  const load = useCallback(() => {
    setD(null);
    api.get("/dashboard", { params: { from: range.from, to: range.to } }).then((r) => setD(r.data));
  }, [range]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Live business snapshot — filter by any date range."
        right={
          <div className="flex items-center gap-2 flex-wrap">
            <DateRangePicker value={range} onChange={setRange} testId="dash-range" />
            <Button
              data-testid="hide-values-btn"
              variant="outline"
              size="icon"
              className="h-10 w-10 bg-white/80"
              onClick={() => setHide((h) => !h)}
              title={hide ? "Show values" : "Hide values"}
            >
              {hide ? <EyeOff size={15}/> : <Eye size={15}/>}
            </Button>
          </div>
        }
      />

      {!d ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="glass rounded-2xl p-5 h-28 animate-pulse">
              <div className="h-3 w-20 bg-slate-200 rounded mb-3"/>
              <div className="h-6 w-28 bg-slate-200 rounded"/>
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* Range KPIs */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <Kpi testid="kpi-range-sales" icon={IndianRupee} label="Range Sales" value={formatINR(d.range_sales)} gradient="from-indigo-500 to-violet-600" sub={`${d.range.days} days`} hidden={hide} />
            <Kpi testid="kpi-range-purchase" icon={ShoppingBag} label="Range Purchase" value={formatINR(d.range_purchase)} gradient="from-sky-500 to-cyan-500" hidden={hide} />
            <ProfitLossCard profit={d.range_profit} loss={d.range_loss} hide={hide} />
            <Kpi testid="kpi-cash-balance" icon={Wallet} label="Cash Balance" value={formatINR(d.cash_balance)} gradient="from-amber-500 to-orange-500" sub="Today" hidden={hide} />
          </section>

          {/* Secondary KPIs */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Kpi testid="kpi-today-sales" icon={IndianRupee} label="Today's Sales" value={formatINR(d.today_sales)} gradient="from-emerald-500 to-teal-600" hidden={hide} />
            <Kpi testid="kpi-today-profit" icon={TrendingUp} label="Today's Profit" value={formatINR(d.today_profit)} gradient="from-fuchsia-500 to-pink-500" hidden={hide} />
            <Kpi testid="kpi-inventory-value" icon={Boxes} label="Inventory Value" value={formatINR(d.inventory_value)} gradient="from-rose-500 to-red-500" hidden={hide} />
            <Kpi testid="kpi-low-stock" icon={AlertTriangle} label="Low Stock" value={d.low_stock_count} sub={`${d.out_of_stock_count} out of stock`} gradient="from-yellow-500 to-amber-600" />
          </section>

          {/* Charts */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="glass rounded-2xl p-6 lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold">Revenue trend</h2>
                  <p className="text-xs text-slate-500">{d.range.from} → {d.range.to} · {d.range.days} days</p>
                </div>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={d.trend} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#6366f1" stopOpacity={0.40}/>
                        <stop offset="100%" stopColor="#6366f1" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.30}/>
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
                <ResponsiveContainer width="100%" height="100%">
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

          {/* Movers */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <MoverList title="Fast moving" icon={Zap} tone="emerald" items={d.fast_moving} renderRight={(it) => `${it.per_day}/day`}/>
            <MoverList title="Slow moving" icon={Snowflake} tone="sky" items={d.slow_moving} renderRight={(it) => `${it.qty} sold`}/>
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
                      <span className="text-slate-800 truncate">{p.name}</span>
                      <span className="text-slate-500 text-xs">{p.stock} in stock</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Recent + Low */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="glass rounded-2xl p-6">
              <h2 className="text-lg font-semibold mb-3">Low stock alerts</h2>
              {d.low_stock_items.length === 0 ? (
                <p className="text-sm text-slate-500">All good. No items below threshold.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {d.low_stock_items.map((p) => (
                    <li key={p.id} className="py-2.5 flex justify-between text-sm">
                      <span className="text-slate-800 truncate">{p.name}</span>
                      <span className="text-amber-700 font-semibold">{p.stock} {p.unit}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="glass rounded-2xl p-6">
              <h2 className="text-lg font-semibold mb-3">Recent sales</h2>
              {d.recent_sales.length === 0 ? <p className="text-sm text-slate-500">No sales in this range.</p> :
                <ul className="divide-y divide-slate-100">
                  {d.recent_sales.map((s) => (
                    <li key={s.id} className="py-2.5 flex justify-between text-sm">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800">{s.number}</div>
                        <div className="text-xs text-slate-500 truncate">{s.party_name}</div>
                      </div>
                      <div className="text-indigo-700 font-semibold whitespace-nowrap">{hide ? "••••" : formatINR(s.total)}</div>
                    </li>
                  ))}
                </ul>
              }
            </div>

            <div className="glass rounded-2xl p-6">
              <h2 className="text-lg font-semibold mb-3">Recent purchases</h2>
              {d.recent_purchases.length === 0 ? <p className="text-sm text-slate-500">No purchases in this range.</p> :
                <ul className="divide-y divide-slate-100">
                  {d.recent_purchases.map((s) => (
                    <li key={s.id} className="py-2.5 flex justify-between text-sm">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800">{s.number}</div>
                        <div className="text-xs text-slate-500 truncate">{s.party_name}</div>
                      </div>
                      <div className="text-sky-700 font-semibold whitespace-nowrap">{hide ? "••••" : formatINR(s.total)}</div>
                    </li>
                  ))}
                </ul>
              }
            </div>
          </section>
        </>
      )}
    </div>
  );
}

const MoverList = ({ title, icon: Icon, tone, items, renderRight }) => {
  const toneCls = { emerald: "text-emerald-600 bg-emerald-50", sky: "text-sky-600 bg-sky-50" }[tone] || "text-slate-600 bg-slate-50";
  return (
    <div className="glass rounded-2xl p-6">
      <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
        <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${toneCls}`}><Icon size={15}/></span>
        {title}
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">No data in this range.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((p, i) => (
            <li key={i} className="py-2.5 flex justify-between text-sm">
              <span className="text-slate-800 truncate">{p.name}</span>
              <span className="text-slate-500 text-xs whitespace-nowrap">{renderRight(p)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const ProfitLossCard = ({ profit, loss, hide }) => (
  <motion.div
    initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
    whileHover={{ y: -3, scale: 1.01 }}
    transition={{ type: "spring", stiffness: 280, damping: 22 }}
    data-testid="kpi-pl"
    className="relative overflow-hidden glass rounded-2xl p-5"
  >
    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-500"/>
    <div className="flex items-start justify-between">
      <div className="text-[11px] uppercase tracking-[0.16em] text-slate-500">Profit & Loss</div>
      <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-emerald-500 via-amber-500 to-rose-500 text-white shadow-md">
        <TrendingUp size={18} />
      </div>
    </div>
    <div className="mt-3 grid grid-cols-2 gap-3">
      <div className="rounded-xl bg-emerald-50/60 border border-emerald-100 px-3 py-2">
        <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-emerald-700">
          <TrendingUp size={11}/> Profit
        </div>
        <div data-testid="pl-profit" className="text-lg font-semibold text-emerald-700 mt-0.5 truncate">
          {hide ? "₹ ••••" : formatINR(profit)}
        </div>
      </div>
      <div className="rounded-xl bg-rose-50/60 border border-rose-100 px-3 py-2">
        <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-rose-700">
          <TrendingDown size={11}/> Loss
        </div>
        <div data-testid="pl-loss" className="text-lg font-semibold text-rose-700 mt-0.5 truncate">
          {hide ? "₹ ••••" : formatINR(loss)}
        </div>
      </div>
    </div>
  </motion.div>
);
