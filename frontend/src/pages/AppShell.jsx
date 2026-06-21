import React, { useState } from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth, can } from "@/lib/auth";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard, Users, Truck, ShoppingCart, ReceiptText, Boxes,
  Megaphone, FileBarChart, Settings as SettingsIcon, LogOut, ScanLine,
  Search, UserCog, StickyNote, Menu, Sparkles, LifeBuoy,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["admin","store_manager","sales_person"] },
  { to: "/pos", label: "POS Billing", icon: ScanLine, roles: ["admin","sales_person"] },
  { to: "/sales", label: "Sales", icon: ReceiptText, roles: ["admin","sales_person","store_manager"] },
  { to: "/purchases", label: "Purchases", icon: ShoppingCart, roles: ["admin","store_manager"] },
  { to: "/inventory", label: "Inventory", icon: Boxes, roles: ["admin","store_manager"] },
  { to: "/customers", label: "Customers", icon: Users, roles: ["admin","sales_person","store_manager"] },
  { to: "/suppliers", label: "Suppliers", icon: Truck, roles: ["admin","store_manager"] },
  { to: "/marketing", label: "Marketing", icon: Megaphone, roles: ["admin"] },
  { to: "/reports", label: "Reports", icon: FileBarChart, roles: ["admin","store_manager"] },
  { to: "/notes", label: "Notes", icon: StickyNote, roles: ["admin","store_manager","sales_person"] },
  { to: "/support", label: "Support", icon: LifeBuoy, roles: ["admin","store_manager","sales_person"] },
  { to: "/users", label: "Users", icon: UserCog, roles: ["admin"] },
  { to: "/settings", label: "Settings", icon: SettingsIcon, roles: ["admin"] },
];

const roleLabel = { admin: "Admin", store_manager: "Store Manager", sales_person: "Sales Person" };

const SidebarContent = ({ user, items, q, setQ, onNavClick, onLogout }) => (
  <>
    <div className="px-5 pt-6 pb-4">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-md shadow-indigo-200">
          <Sparkles size={18} className="text-white" />
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400">NX-One</div>
          <div className="text-sm font-semibold text-slate-900 -mt-0.5">Smart Business</div>
        </div>
      </div>
      <div className="mt-5 relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          data-testid="sidebar-search"
          value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Search menu..."
          className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white/80 border border-slate-200 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all"
        />
      </div>
    </div>

    <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
      {items.map((it, idx) => {
        const Icon = it.icon;
        return (
          <motion.div
            key={it.to}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.02 }}
          >
            <NavLink
              to={it.to}
              end={it.to === "/"}
              onClick={onNavClick}
              data-testid={`nav-${it.label.toLowerCase().replace(/\s+/g, "-")}`}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all duration-200 ${
                  isActive
                    ? "bg-gradient-to-r from-indigo-50 to-violet-50 text-indigo-700 font-medium shadow-sm"
                    : "text-slate-600 hover:bg-white/70 hover:text-slate-900 hover:translate-x-0.5"
                }`
              }
            >
              <Icon size={17} />
              <span>{it.label}</span>
            </NavLink>
          </motion.div>
        );
      })}
    </nav>

    <div className="p-3 border-t border-white/60">
      <div className="flex items-center gap-3 px-2 py-2">
        <Avatar className="h-9 w-9 ring-2 ring-white">
          <AvatarFallback className="bg-gradient-to-br from-indigo-100 to-violet-100 text-indigo-700 text-xs font-semibold">
            {user?.name?.split(" ").map((n) => n[0]).join("").slice(0,2)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium truncate">{user?.name}</div>
          <div className="text-xs text-slate-500">{roleLabel[user?.role]}</div>
        </div>
        <Button
          data-testid="logout-btn"
          size="icon" variant="ghost"
          onClick={onLogout}
          className="text-slate-500 hover:text-rose-600 hover:bg-rose-50"
        >
          <LogOut size={16} />
        </Button>
      </div>
      <div className="mt-2 text-center text-[9px] uppercase tracking-[0.2em] text-slate-400">
        Powered by <span className="text-indigo-500 font-semibold">NXTron</span>
      </div>
    </div>
  </>
);

export default function AppShell() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [q, setQ] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  const items = NAV.filter((n) => can(user, n.roles));
  const filtered = q ? items.filter((i) => i.label.toLowerCase().includes(q.toLowerCase())) : items;

  const onLogout = () => { logout(); nav("/login"); };

  return (
    <div className="min-h-screen flex">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 fixed inset-y-0 left-0 flex-col glass-strong border-r border-white/60 z-30">
        <SidebarContent user={user} items={filtered} q={q} setQ={setQ} onLogout={onLogout} />
      </aside>

      {/* Mobile top bar */}
      <header className="md:hidden fixed top-0 inset-x-0 h-14 z-30 glass-strong border-b border-white/60 flex items-center justify-between px-4">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button data-testid="mobile-menu-btn" size="icon" variant="ghost">
              <Menu size={20}/>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0 w-72 flex flex-col">
            <SidebarContent
              user={user} items={filtered} q={q} setQ={setQ}
              onNavClick={() => setMobileOpen(false)}
              onLogout={() => { setMobileOpen(false); onLogout(); }}
            />
          </SheetContent>
        </Sheet>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center">
            <Sparkles size={14} className="text-white" />
          </div>
          <div className="text-sm font-semibold">NX-One</div>
        </div>
        <Button size="icon" variant="ghost" onClick={onLogout} className="text-slate-500"><LogOut size={16}/></Button>
      </header>

      {/* Main */}
      <main className="flex-1 min-h-screen md:ml-64 pt-20 md:pt-8 px-4 md:px-8 pb-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={loc.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22 }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
