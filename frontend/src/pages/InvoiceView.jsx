import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api, { formatINR } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Printer, ArrowLeft } from "lucide-react";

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
  const isMarg = settings.invoice_template === "marg";
  const isModern = settings.invoice_template === "modern";
  const taxable = tx.subtotal;
  const cgst = tx.gst_total / 2;
  const sgst = tx.gst_total / 2;
  const brand = settings.brand_name || settings.company_name;

  // Modern template
  if (isModern) {
    return (
      <div className="min-h-screen bg-slate-100 p-6">
        <div className="max-w-4xl mx-auto">
          <div className="no-print flex items-center justify-between mb-4">
            <Button variant="outline" onClick={() => nav(-1)}><ArrowLeft size={16} className="mr-1"/>Back</Button>
            <Button data-testid="invoice-print" onClick={() => window.print()} className="bg-gradient-to-r from-indigo-500 to-violet-600 hover:opacity-90"><Printer size={16} className="mr-1"/>Print / Save PDF</Button>
          </div>
          <div className="bg-white shadow-xl overflow-hidden rounded-2xl">
            <div className="bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 text-white p-8 relative">
              <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -mr-32 -mt-32"/>
              <div className="absolute bottom-0 right-0 w-40 h-40 bg-white/5 rounded-full -mr-20 -mb-20"/>
              <div className="relative flex justify-between items-start gap-4">
                <div>
                  {settings.logo_url && <img src={settings.logo_url} alt="logo" className="h-14 mb-3 brightness-0 invert"/>}
                  <h1 className="text-3xl font-bold">{settings.company_name}</h1>
                  {settings.brand_name && <div className="text-xs uppercase tracking-[0.2em] opacity-80 mt-1">{settings.brand_name}</div>}
                  <div className="text-xs opacity-80 mt-3 space-y-0.5">
                    <div>{settings.address}</div>
                    <div>{settings.phone} · {settings.email}</div>
                    {settings.website && <div>{settings.website}</div>}
                    {settings.gst_number && <div className="font-mono">GSTIN: {settings.gst_number}</div>}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-[0.2em] opacity-70">Invoice</div>
                  <div className="text-2xl font-bold">{tx.number}</div>
                  <div className="text-xs opacity-80 mt-1">{tx.created_at?.slice(0,10)}</div>
                  <div className="mt-3 inline-block bg-white/20 backdrop-blur rounded-lg px-3 py-1.5">
                    <div className="text-[9px] uppercase tracking-wider opacity-80">Total Due</div>
                    <div className="text-xl font-bold">{formatINR(tx.total)}</div>
                  </div>
                </div>
              </div>
            </div>
            <div className="p-8">
              <div className="grid grid-cols-2 gap-6 mb-6">
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-slate-500">Bill To</div>
                  <div className="font-semibold text-slate-900 mt-1">{tx.party_name}</div>
                  {tx.customer_type && <div className="text-[10px] uppercase tracking-wider text-indigo-600 mt-0.5">{tx.customer_type}</div>}
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-widest text-slate-500">Payment</div>
                  <div className="font-semibold uppercase mt-1">{tx.payment_mode}</div>
                </div>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b-2 border-indigo-600">
                    <th className="text-left py-2 text-xs uppercase tracking-wider text-slate-500">Item</th>
                    <th className="text-right py-2 text-xs uppercase tracking-wider text-slate-500">Qty</th>
                    <th className="text-right py-2 text-xs uppercase tracking-wider text-slate-500">Rate</th>
                    <th className="text-right py-2 text-xs uppercase tracking-wider text-slate-500">GST</th>
                    <th className="text-right py-2 text-xs uppercase tracking-wider text-slate-500">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {tx.items.map((it, i) => {
                    const line = it.qty * it.price - it.discount;
                    const tot = line + line * (it.gst_percent / 100);
                    return (
                      <tr key={i} className="border-b border-slate-100">
                        <td className="py-3">{it.name}</td>
                        <td className="text-right">{it.qty}</td>
                        <td className="text-right">{formatINR(it.price)}</td>
                        <td className="text-right">{it.gst_percent}%</td>
                        <td className="text-right font-semibold">{formatINR(tot)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="flex justify-end mt-4">
                <div className="w-72 text-sm space-y-1">
                  <div className="flex justify-between"><span>Taxable</span><span>{formatINR(taxable)}</span></div>
                  <div className="flex justify-between"><span>CGST</span><span>{formatINR(cgst)}</span></div>
                  <div className="flex justify-between"><span>SGST</span><span>{formatINR(sgst)}</span></div>
                  <div className="flex justify-between"><span>Discount</span><span>-{formatINR(tx.discount)}</span></div>
                  <div className="flex justify-between text-lg font-bold border-t-2 border-indigo-600 pt-2 mt-1 text-indigo-700">
                    <span>Grand Total</span><span>{formatINR(tx.total)}</span>
                  </div>
                </div>
              </div>
              <div className="mt-6 text-sm italic text-slate-700">{toWords(tx.total)}</div>

              {(settings.upi_id || settings.qr_code_url || settings.bank_name) && (
                <div className="mt-6 bg-gradient-to-r from-indigo-50 to-violet-50 rounded-xl p-4 grid grid-cols-2 gap-4">
                  {settings.qr_code_url && <img src={settings.qr_code_url} alt="UPI QR" className="w-24 h-24 object-contain bg-white rounded-lg border"/>}
                  <div className="text-xs space-y-0.5">
                    {settings.upi_id && <div><b>UPI:</b> <span className="font-mono">{settings.upi_id}</span></div>}
                    {settings.bank_name && <div><b>Bank:</b> {settings.bank_name}</div>}
                    {settings.bank_account_number && <div><b>A/c:</b> <span className="font-mono">{settings.bank_account_number}</span></div>}
                    {settings.ifsc_code && <div><b>IFSC:</b> <span className="font-mono">{settings.ifsc_code}</span></div>}
                  </div>
                </div>
              )}

              <div className="mt-6 flex justify-between items-end text-xs text-slate-500 border-t pt-4">
                <div>
                  {settings.social_facebook && <div>FB: {settings.social_facebook}</div>}
                  {settings.social_instagram && <div>IG: {settings.social_instagram}</div>}
                  <div className="mt-1">{settings.invoice_footer}</div>
                </div>
                <div className="text-right">
                  {settings.signature_url && <img src={settings.signature_url} alt="sig" className="h-10 object-contain ml-auto"/>}
                  <div className="mt-1">Authorised Signatory</div>
                </div>
              </div>
              <div className="text-center text-[10px] uppercase tracking-[0.2em] text-slate-400 mt-4 pt-4 border-t border-dashed">
                NX-One · Powered by NXTron Technologies
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Marg ERP-style: compact, tabular, dense
  if (isMarg) {
    return (
      <div className="min-h-screen bg-slate-100 p-6">
        <div className="max-w-4xl mx-auto">
          <div className="no-print flex items-center justify-between mb-4">
            <Button variant="outline" onClick={() => nav(-1)}><ArrowLeft size={16} className="mr-1"/>Back</Button>
            <Button data-testid="invoice-print" onClick={() => window.print()} className="bg-gradient-to-r from-indigo-500 to-violet-600 hover:opacity-90"><Printer size={16} className="mr-1"/>Print / Save PDF</Button>
          </div>
          <div className="bg-white shadow-lg p-6 border" id="invoice">
            <div className="text-center border-b-2 border-slate-900 pb-2">
              <h1 className="text-xl font-bold uppercase">{settings.company_name}</h1>
              <div className="text-[11px]">{settings.address}</div>
              <div className="text-[11px]">Ph: {settings.phone} · GSTIN: {settings.gst_number} · PAN: {settings.pan_number}</div>
            </div>
            <div className="text-center text-xs uppercase font-bold tracking-widest mt-2">Tax Invoice</div>
            <div className="grid grid-cols-2 mt-2 text-[11px] border border-slate-300">
              <div className="border-r border-slate-300 p-2">
                <div><b>Bill To:</b> {tx.party_name}</div>
                <div className="uppercase text-slate-500 text-[10px]">{tx.customer_type}</div>
              </div>
              <div className="p-2">
                <div><b>Invoice No:</b> {tx.number}</div>
                <div><b>Date:</b> {tx.created_at?.slice(0,10)}</div>
                <div><b>Payment:</b> {tx.payment_mode.toUpperCase()}</div>
              </div>
            </div>
            <table className="w-full text-[11px] mt-2 border-collapse border border-slate-300">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 p-1">#</th>
                  <th className="border border-slate-300 p-1 text-left">Item</th>
                  <th className="border border-slate-300 p-1">HSN</th>
                  <th className="border border-slate-300 p-1">Qty</th>
                  <th className="border border-slate-300 p-1">Rate</th>
                  <th className="border border-slate-300 p-1">Disc</th>
                  <th className="border border-slate-300 p-1">Taxable</th>
                  <th className="border border-slate-300 p-1">GST%</th>
                  <th className="border border-slate-300 p-1">Amount</th>
                </tr>
              </thead>
              <tbody>
                {tx.items.map((it, i) => {
                  const line = it.qty * it.price - it.discount;
                  const tot = line + line * (it.gst_percent / 100);
                  return (
                    <tr key={i}>
                      <td className="border border-slate-300 p-1 text-center">{i+1}</td>
                      <td className="border border-slate-300 p-1">{it.name}</td>
                      <td className="border border-slate-300 p-1 text-center">—</td>
                      <td className="border border-slate-300 p-1 text-right">{it.qty}</td>
                      <td className="border border-slate-300 p-1 text-right">{formatINR(it.price)}</td>
                      <td className="border border-slate-300 p-1 text-right">{formatINR(it.discount)}</td>
                      <td className="border border-slate-300 p-1 text-right">{formatINR(line)}</td>
                      <td className="border border-slate-300 p-1 text-right">{it.gst_percent}%</td>
                      <td className="border border-slate-300 p-1 text-right font-semibold">{formatINR(tot)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50">
                  <td colSpan="6" className="border border-slate-300 p-1 text-right font-semibold">Taxable</td>
                  <td colSpan="2" className="border border-slate-300 p-1 text-right">{formatINR(taxable)}</td>
                  <td className="border border-slate-300 p-1"></td>
                </tr>
                <tr className="bg-slate-50">
                  <td colSpan="6" className="border border-slate-300 p-1 text-right">CGST + SGST</td>
                  <td colSpan="2" className="border border-slate-300 p-1 text-right">{formatINR(tx.gst_total)}</td>
                  <td className="border border-slate-300 p-1"></td>
                </tr>
                <tr className="bg-slate-100 font-bold">
                  <td colSpan="6" className="border border-slate-300 p-1 text-right">Grand Total</td>
                  <td colSpan="3" className="border border-slate-300 p-1 text-right">{formatINR(tx.total)}</td>
                </tr>
              </tfoot>
            </table>
            <div className="text-[11px] mt-2 italic">{toWords(tx.total)}</div>
            <div className="grid grid-cols-2 mt-4 text-[11px] gap-4">
              <div>
                <b>Terms & Conditions:</b>
                <ol className="list-decimal ml-4 mt-1">
                  <li>Goods once sold will not be taken back.</li>
                  <li>Subject to local jurisdiction.</li>
                </ol>
              </div>
              <div className="text-right">
                {settings.signature_url && <img src={settings.signature_url} alt="sig" className="h-10 ml-auto"/>}
                <div>Authorised Signatory</div>
              </div>
            </div>
            <div className="text-center text-[10px] text-slate-500 mt-3 border-t pt-2">
              {settings.invoice_footer} · NX-One · NXTron Technologies
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="no-print flex items-center justify-between mb-4">
          <Button variant="outline" onClick={() => nav(-1)}><ArrowLeft size={16} className="mr-1"/>Back</Button>
          <Button data-testid="invoice-print" onClick={() => window.print()} className="bg-gradient-to-r from-indigo-500 to-violet-600 hover:opacity-90"><Printer size={16} className="mr-1"/>Print / Save PDF</Button>
        </div>

        <div className="bg-white shadow-lg p-10 border" id="invoice">
          {/* Header */}
          {isSimple ? (
            <div className="text-center border-b-2 border-slate-800 pb-4">
              <div className="flex items-center justify-center gap-3 mb-1">
                {settings.logo_url && <img src={settings.logo_url} alt="logo" className="h-12 object-contain"/>}
                <h1 className="text-2xl font-bold">{settings.company_name}</h1>
              </div>
              {settings.brand_name && settings.brand_name !== settings.company_name &&
                <div className="text-xs uppercase tracking-widest text-indigo-600 font-medium -mt-0.5 mb-1">{settings.brand_name}</div>
              }
              <div className="text-sm text-slate-600">{settings.address}</div>
              <div className="text-sm text-slate-600">
                {settings.gst_number && <>GST: {settings.gst_number} · </>}
                {settings.phone && <>Ph: {settings.phone}</>}
              </div>
              {settings.email && <div className="text-sm text-slate-600">{settings.email} {settings.website && <>· {settings.website}</>}</div>}
            </div>
          ) : (
            <div className="flex justify-between items-start border-b-2 border-slate-800 pb-4">
              <div className="flex gap-4">
                {settings.logo_url && <img src={settings.logo_url} alt="logo" className="h-16 w-16 object-contain"/>}
                <div>
                  <h1 className="text-3xl font-bold text-slate-900">{settings.company_name}</h1>
                  {settings.brand_name && settings.brand_name !== settings.company_name &&
                    <div className="text-xs uppercase tracking-widest text-indigo-600 font-medium mt-0.5">{settings.brand_name}</div>
                  }
                  <div className="text-sm text-slate-600 mt-1">{settings.address}</div>
                  <div className="text-sm text-slate-600">
                    {settings.phone && <>Ph: {settings.phone}</>}{settings.email && <> · {settings.email}</>}
                  </div>
                  {settings.website && <div className="text-sm text-slate-600">{settings.website}</div>}
                  {settings.gst_number && <div className="text-sm font-mono mt-1">GSTIN: {settings.gst_number}</div>}
                  {settings.pan_number && <div className="text-sm font-mono">PAN: {settings.pan_number}</div>}
                </div>
              </div>
              <div className="text-right">
                {settings.brand_logo_url && <img src={settings.brand_logo_url} alt="brand" className="h-10 object-contain ml-auto mb-2"/>}
                <div className="text-xs uppercase tracking-widest text-slate-500">Tax Invoice</div>
                <div className="text-lg font-bold">{tx.number}</div>
                <div className="text-sm text-slate-600">{tx.created_at?.slice(0,10)}</div>
              </div>
            </div>
          )}

          {!isSimple && (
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
          )}

          {isSimple && (
            <div className="flex justify-between mt-4 text-sm">
              <div><b>Invoice:</b> {tx.number}</div>
              <div><b>Date:</b> {tx.created_at?.slice(0,10)}</div>
              <div><b>Customer:</b> {tx.party_name}</div>
            </div>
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

          {/* Banking + UPI block when applicable */}
          {!isSimple && (settings.bank_name || settings.upi_id || settings.qr_code_url) && (
            <div className="mt-6 border-t pt-4 grid grid-cols-2 gap-6 text-xs">
              {(settings.bank_name || settings.bank_account_number) && (
                <div>
                  <div className="font-semibold text-slate-800 mb-1">Bank Details</div>
                  <div className="space-y-0.5 text-slate-600">
                    {settings.bank_name && <div>Bank: <span className="font-medium text-slate-800">{settings.bank_name}</span></div>}
                    {settings.bank_account_holder && <div>A/c Holder: {settings.bank_account_holder}</div>}
                    {settings.bank_account_number && <div>A/c No: <span className="font-mono">{settings.bank_account_number}</span></div>}
                    {settings.ifsc_code && <div>IFSC: <span className="font-mono">{settings.ifsc_code}</span></div>}
                    {settings.bank_branch && <div>Branch: {settings.bank_branch}</div>}
                  </div>
                </div>
              )}
              {(settings.upi_id || settings.qr_code_url) && (
                <div className="flex gap-3">
                  {settings.qr_code_url && (
                    <img src={settings.qr_code_url} alt="UPI QR" className="w-24 h-24 object-contain border rounded"/>
                  )}
                  <div>
                    <div className="font-semibold text-slate-800 mb-1">Pay via UPI</div>
                    {settings.upi_id && <div className="font-mono text-slate-700">{settings.upi_id}</div>}
                    <div className="text-slate-500 mt-1">Scan QR or pay to this UPI ID.</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {!isSimple && (
            <div className="mt-8 grid grid-cols-2 gap-6 text-xs text-slate-600 border-t pt-4">
              <div>
                <div className="font-semibold text-slate-800 mb-1">Terms &amp; Conditions</div>
                <ol className="list-decimal ml-4 space-y-0.5">
                  <li>Goods once sold will not be taken back.</li>
                  <li>Subject to local jurisdiction.</li>
                  <li>Please pay within due date.</li>
                </ol>
              </div>
              <div className="text-right">
                {settings.signature_url && (
                  <img src={settings.signature_url} alt="signature" className="h-12 object-contain ml-auto mb-1"/>
                )}
                <div className={`${settings.signature_url ? "" : "mt-8 border-t border-slate-400 inline-block pt-1 px-8"} text-sm`}>
                  Authorised Signatory
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 text-center text-xs text-slate-500 border-t pt-3">
            {settings.invoice_footer}
            <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400 mt-2">
              Generated with NX-One · Powered by NXTron Technologies · {brand}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
