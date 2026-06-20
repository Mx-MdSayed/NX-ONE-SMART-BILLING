import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api, { formatINR } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Printer, ArrowLeft } from "lucide-react";

// Convert number to words (Indian format)
function toWords(num) {
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  function two(n) { return n < 20 ? a[n] : b[Math.floor(n / 10)] + (n % 10 ? " " + a[n % 10] : ""); }
  function three(n) { return Math.floor(n / 100) ? a[Math.floor(n / 100)] + " Hundred " + two(n % 100) : two(n); }
  num = Math.floor(num);
  if (!num) return "Zero";
  let s = "";
  const cr = Math.floor(num / 10000000); num %= 10000000;
  const lk = Math.floor(num / 100000); num %= 100000;
  const th = Math.floor(num / 1000); num %= 1000;
  if (cr) s += three(cr) + " Crore ";
  if (lk) s += two(lk) + " Lakh ";
  if (th) s += two(th) + " Thousand ";
  if (num) s += three(num);
  return s.trim() + " Rupees Only";
}

export default function InvoiceView() {
  const { id } = useParams();
  const nav = useNavigate();
  const [tx, setTx] = useState(null);
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    api.get(`/sales/${id}`).then((r) => setTx(r.data));
    api.get("/settings").then((r) => setSettings(r.data));
  }, [id]);

  if (!tx || !settings) return <div className="p-10 text-slate-500">Loading...</div>;

  const isSimple = settings.invoice_template === "simple";
  const taxable = tx.subtotal;
  const cgst = tx.gst_total / 2;
  const sgst = tx.gst_total / 2;

  return (
    <div className="min-h-screen bg-slate-100 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="no-print flex items-center justify-between mb-4">
          <Button variant="outline" onClick={() => nav(-1)}><ArrowLeft size={16} className="mr-1"/>Back</Button>
          <Button data-testid="invoice-print" onClick={() => window.print()} className="bg-indigo-600 hover:bg-indigo-700"><Printer size={16} className="mr-1"/>Print / Save PDF</Button>
        </div>

        <div className="bg-white shadow-lg p-10 border" id="invoice">
          {isSimple ? (
            <>
              <div className="text-center border-b-2 border-slate-800 pb-4">
                <h1 className="text-2xl font-bold">{settings.company_name}</h1>
                <div className="text-sm text-slate-600">{settings.address}</div>
                <div className="text-sm text-slate-600">GST: {settings.gst_number} · Ph: {settings.phone}</div>
              </div>
              <div className="flex justify-between mt-4 text-sm">
                <div><b>Invoice:</b> {tx.number}</div>
                <div><b>Date:</b> {tx.created_at?.slice(0,10)}</div>
                <div><b>Customer:</b> {tx.party_name}</div>
              </div>
            </>
          ) : (
            <>
              <div className="flex justify-between items-start border-b-2 border-slate-800 pb-4">
                <div>
                  <h1 className="text-3xl font-bold text-slate-900">{settings.company_name}</h1>
                  <div className="text-sm text-slate-600 mt-1">{settings.address}</div>
                  <div className="text-sm text-slate-600">Ph: {settings.phone} · {settings.email}</div>
                  <div className="text-sm font-mono mt-1">GSTIN: {settings.gst_number}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs uppercase tracking-widest text-slate-500">Tax Invoice</div>
                  <div className="text-lg font-bold">{tx.number}</div>
                  <div className="text-sm text-slate-600">{tx.created_at?.slice(0,10)}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mt-4 text-sm">
                <div className="border p-3 rounded">
                  <div className="text-xs uppercase tracking-wider text-slate-500">Bill To</div>
                  <div className="font-semibold mt-1">{tx.party_name}</div>
                  {tx.customer_type && (
                    <div className="text-[10px] uppercase tracking-wider text-indigo-600 mt-0.5">{tx.customer_type}</div>
                  )}
                </div>
                <div className="border p-3 rounded">
                  <div className="text-xs uppercase tracking-wider text-slate-500">Payment</div>
                  <div className="font-semibold mt-1 uppercase">{tx.payment_mode}</div>
                </div>
              </div>
            </>
          )}

          <table className="w-full mt-5 text-sm border-collapse">
            <thead>
              <tr className="bg-slate-100 border-y border-slate-300">
                <th className="text-left p-2">#</th>
                <th className="text-left p-2">Item</th>
                <th className="text-right p-2">Qty</th>
                <th className="text-right p-2">Rate</th>
                {!isSimple && <th className="text-right p-2">Disc</th>}
                <th className="text-right p-2">GST</th>
                <th className="text-right p-2">Amount</th>
              </tr>
            </thead>
            <tbody>
              {tx.items.map((it, i) => {
                const line = it.qty * it.price - it.discount;
                const total = line + line * (it.gst_percent / 100);
                return (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="p-2">{i + 1}</td>
                    <td className="p-2">{it.name}</td>
                    <td className="text-right p-2">{it.qty}</td>
                    <td className="text-right p-2">{formatINR(it.price)}</td>
                    {!isSimple && <td className="text-right p-2">{formatINR(it.discount)}</td>}
                    <td className="text-right p-2">{it.gst_percent}%</td>
                    <td className="text-right p-2 font-medium">{formatINR(total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="flex justify-end mt-4">
            <div className="w-72 text-sm space-y-1">
              <div className="flex justify-between"><span>Taxable Amount</span><span>{formatINR(taxable)}</span></div>
              {!isSimple && <>
                <div className="flex justify-between"><span>CGST</span><span>{formatINR(cgst)}</span></div>
                <div className="flex justify-between"><span>SGST</span><span>{formatINR(sgst)}</span></div>
              </>}
              {isSimple && <div className="flex justify-between"><span>Total GST</span><span>{formatINR(tx.gst_total)}</span></div>}
              <div className="flex justify-between"><span>Discount</span><span>-{formatINR(tx.discount)}</span></div>
              <div className="flex justify-between text-base font-bold border-t-2 border-slate-800 pt-2 mt-1">
                <span>Grand Total</span><span>{formatINR(tx.total)}</span>
              </div>
            </div>
          </div>

          <div className="mt-6 text-sm">
            <div className="text-xs uppercase tracking-wider text-slate-500">Amount in words</div>
            <div className="italic mt-0.5">{toWords(tx.total)}</div>
          </div>

          {!isSimple && (
            <div className="mt-8 grid grid-cols-2 gap-6 text-xs text-slate-600 border-t pt-4">
              <div>
                <div className="font-semibold text-slate-800 mb-1">Terms & Conditions</div>
                <ol className="list-decimal ml-4 space-y-0.5">
                  <li>Goods once sold will not be taken back.</li>
                  <li>Subject to local jurisdiction.</li>
                  <li>Please pay within due date.</li>
                </ol>
              </div>
              <div className="text-right">
                <div className="mt-8 border-t border-slate-400 inline-block pt-1 px-8 text-sm">
                  Authorised Signatory
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 text-center text-xs text-slate-500 border-t pt-3">
            {settings.invoice_footer}
            <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400 mt-2">
              Generated with NX-One · Powered by NXTron Technologies
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
