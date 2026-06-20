import React, { useEffect, useState } from "react";
import api, { API, formatINR } from "@/lib/api";
import { PageHeader } from "@/components/Shared";
import { Button } from "@/components/ui/button";
import { Download, FileSpreadsheet } from "lucide-react";

const reports = [
  { key: "sales", title: "Sales Report", desc: "All invoices with totals & GST." },
  { key: "purchases", title: "Purchase Report", desc: "Stock-in transactions from suppliers." },
  { key: "inventory", title: "Inventory Report", desc: "Current stock and value of all SKUs." },
];

export default function Reports() {
  const [pl, setPl] = useState(null);

  useEffect(() => { api.get("/reports/profit-loss").then((r) => setPl(r.data)).catch(() => {}); }, []);

  const download = async (key) => {
    const { data } = await api.get(`/reports/${key}`);
    const blob = new Blob([data], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${key}-report.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <PageHeader title="Reports" subtitle="Export your business data instantly." />

      {pl && (
        <div className="glass rounded-2xl p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Profit & Loss summary</h2>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[
              ["Revenue", pl.revenue, "text-slate-900"],
              ["COGS", pl.cogs, "text-slate-600"],
              ["Gross Profit", pl.gross_profit, "text-emerald-600"],
              ["Expenses", pl.expenses, "text-rose-600"],
              ["Net Profit", pl.net_profit, "text-indigo-700"],
            ].map(([l, v, c]) => (
              <div key={l}>
                <div className="text-xs uppercase tracking-wider text-slate-500">{l}</div>
                <div className={`text-xl font-semibold mt-1 ${c}`}>{formatINR(v)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {reports.map((r) => (
          <div key={r.key} className="glass rounded-2xl p-6">
            <FileSpreadsheet className="text-indigo-500 mb-3" size={20}/>
            <h3 className="text-lg font-semibold">{r.title}</h3>
            <p className="text-sm text-slate-500 mt-1">{r.desc}</p>
            <Button data-testid={`download-${r.key}`} onClick={() => download(r.key)} className="mt-4 bg-indigo-600 hover:bg-indigo-700">
              <Download size={15} className="mr-2"/>Download CSV
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
