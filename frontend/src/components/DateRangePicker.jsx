import React, { useState, useEffect } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Calendar as CalendarIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { format, startOfMonth, endOfMonth, subMonths, startOfWeek, endOfWeek } from "date-fns";

const fmt = (d) => (d ? format(d, "yyyy-MM-dd") : "");
const label = (d) => (d ? format(d, "MMM d, yyyy") : "...");

const PRESETS = (now = new Date()) => {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const y = new Date(today); y.setDate(y.getDate() - 1);
  return [
    { key: "today", label: "Today", from: today, to: today },
    { key: "yesterday", label: "Yesterday", from: y, to: y },
    { key: "thisWeek", label: "This Week", from: startOfWeek(today, { weekStartsOn: 1 }), to: endOfWeek(today, { weekStartsOn: 1 }) },
    { key: "thisMonth", label: "This Month", from: startOfMonth(today), to: endOfMonth(today) },
    { key: "lastMonth", label: "Last Month", from: startOfMonth(subMonths(today, 1)), to: endOfMonth(subMonths(today, 1)) },
    { key: "last30", label: "Last 30 Days", from: new Date(today.getTime() - 29 * 86400000), to: today },
  ];
};

export default function DateRangePicker({ value, onChange, testId = "date-range" }) {
  const [open, setOpen] = useState(false);
  const presets = PRESETS();
  const from = value?.from ? new Date(value.from) : null;
  const to = value?.to ? new Date(value.to) : null;

  const apply = (f, t) => {
    onChange({ from: fmt(f), to: fmt(t) });
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          data-testid={`${testId}-trigger`}
          className="h-10 bg-white/80 backdrop-blur border-slate-200 gap-2 font-normal"
        >
          <CalendarIcon size={15} className="text-indigo-500" />
          <span className="text-sm">
            {from ? label(from) : "From"} <span className="text-slate-400 mx-1">→</span> {to ? label(to) : "To"}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-auto" align="end">
        <div className="grid sm:grid-cols-[160px_auto]">
          <div className="border-r p-2 space-y-1 bg-slate-50">
            {presets.map((p) => (
              <button
                key={p.key}
                data-testid={`${testId}-preset-${p.key}`}
                onClick={() => apply(p.from, p.to)}
                className="block w-full text-left text-sm px-3 py-2 rounded-lg hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="p-2">
            <Calendar
              mode="range"
              selected={{ from, to }}
              onSelect={(r) => { if (r?.from && r?.to) apply(r.from, r.to); else if (r?.from) onChange({ from: fmt(r.from), to: value?.to }); }}
              numberOfMonths={1}
              initialFocus
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
