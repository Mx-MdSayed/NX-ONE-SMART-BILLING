import React from "react";
import { motion } from "framer-motion";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/api";
import { Printer, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

// Animated CSS checkmark drawn with SVG strokes
const SuccessIcon = () => (
  <div className="relative">
    <motion.div
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 14 }}
      className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 shadow-xl shadow-emerald-200 flex items-center justify-center"
    >
      <svg viewBox="0 0 52 52" className="w-12 h-12">
        <motion.circle
          cx="26" cy="26" r="24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, ease: "easeOut" }}
        />
        <motion.path
          d="M14 27 L23 36 L40 18" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.35, duration: 0.45, ease: "easeOut" }}
        />
      </svg>
    </motion.div>
    {/* Pulse ring */}
    <motion.div
      initial={{ scale: 0.8, opacity: 0.5 }}
      animate={{ scale: 1.6, opacity: 0 }}
      transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
      className="absolute inset-0 m-auto w-20 h-20 rounded-full bg-emerald-300/40 -z-10"
    />
  </div>
);

export default function BillSuccessDialog({ open, onClose, bill, onNew, autoCloseMs = 4500 }) {
  const nav = useNavigate();

  React.useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => onClose?.(), autoCloseMs);
    return () => clearTimeout(t);
  }, [open, onClose, autoCloseMs]);

  if (!bill) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose?.()}>
      <DialogContent
        data-testid="bill-success-dialog"
        className="max-w-md p-0 overflow-hidden border-0 shadow-2xl"
      >
        <div className="relative bg-gradient-to-br from-white via-emerald-50/40 to-white p-8">
          <SuccessIcon/>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="text-center mt-5"
          >
            <h2 className="text-2xl font-semibold text-slate-900">Bill Created Successfully</h2>
            <p className="text-sm text-slate-500 mt-1">Stock and reports updated automatically.</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.75 }}
            className="mt-6 mx-auto max-w-xs bg-white rounded-2xl border border-slate-100 divide-y divide-slate-100 shadow-sm"
          >
            <Row label="Invoice No" value={bill.number} mono/>
            <Row label="Customer" value={bill.party_name}/>
            <Row label="Payment" value={(bill.payment_mode || "").toUpperCase()}/>
            <Row label="Total Amount" value={formatINR(bill.total)} highlight/>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.95 }}
            className="mt-6 grid grid-cols-2 gap-3"
          >
            <Button
              data-testid="bill-success-print"
              onClick={() => nav(`/invoice/${bill.id}`)}
              className="h-11 bg-gradient-to-r from-indigo-500 to-violet-600 hover:opacity-90"
            >
              <Printer size={15} className="mr-1.5"/>Print Invoice
            </Button>
            <Button
              data-testid="bill-success-new"
              onClick={() => { onClose?.(); onNew?.(); }}
              variant="outline"
              className="h-11"
            >
              <Plus size={15} className="mr-1.5"/>New Bill
            </Button>
          </motion.div>
          <div className="text-center text-[10px] uppercase tracking-[0.2em] text-slate-400 mt-5">
            Auto-closing in {Math.round(autoCloseMs / 1000)}s
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const Row = ({ label, value, mono, highlight }) => (
  <div className="flex items-center justify-between px-4 py-2.5">
    <span className="text-xs uppercase tracking-wider text-slate-500">{label}</span>
    <span className={`text-sm font-semibold text-right ${mono ? "font-mono" : ""} ${highlight ? "text-emerald-700 text-base" : "text-slate-900"}`}>{value}</span>
  </div>
);
