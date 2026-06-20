import React, { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { errMsg } from "@/lib/api";
import { Sparkles, LogIn } from "lucide-react";

const demoUsers = [
  { username: "admin", password: "Admin@123", label: "Admin", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  { username: "store", password: "Store@123", label: "Store Manager", color: "bg-sky-50 text-sky-700 border-sky-200" },
  { username: "sales", password: "Sales@123", label: "Sales Person", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
];

export default function Login() {
  const { user, login, loading } = useAuth();
  const nav = useNavigate();
  const [username, setU] = useState("admin");
  const [password, setP] = useState("Admin@123");

  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    try {
      await login(username, password);
      toast.success("Welcome back!");
      nav("/", { replace: true });
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const quickLogin = async (u) => {
    setU(u.username); setP(u.password);
    try {
      await login(u.username, u.password);
      toast.success(`Signed in as ${u.label}`);
      nav("/", { replace: true });
    } catch (err) { toast.error(errMsg(err)); }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-5xl grid md:grid-cols-2 gap-8 items-center"
      >
        {/* Brand panel */}
        <div className="hidden md:block">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-200">
              <Sparkles className="text-white" size={22} />
            </div>
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-slate-500">NX-One</div>
              <div className="text-xl font-semibold text-slate-900">Smart Business Management</div>
            </div>
          </div>
          <h1 className="text-4xl lg:text-5xl font-semibold tracking-tight text-slate-900 leading-[1.1]">
            Run your shop with calm clarity.
          </h1>
          <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-md">
            A simple billing, inventory & accounting workspace your team can learn in 10 minutes.
            Sell faster, restock smarter, and see profit in real time.
          </p>
          <div className="mt-8 space-y-2">
            {demoUsers.map((u) => (
              <button
                key={u.username}
                data-testid={`quick-login-${u.username}`}
                onClick={() => quickLogin(u)}
                className={`w-full text-left px-4 py-3 rounded-xl border ${u.color} hover:scale-[1.01] transition-transform`}
              >
                <div className="text-sm font-semibold">{u.label}</div>
                <div className="text-xs opacity-70 font-mono">{u.username} / {u.password}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Form */}
        <div className="glass rounded-[24px] p-8 md:p-10">
          <div className="md:hidden flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 flex items-center justify-center">
              <Sparkles className="text-white" size={20} />
            </div>
            <div className="text-lg font-semibold">NX-One</div>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Sign in</h2>
          <p className="text-sm text-slate-500 mt-1">Use your account to access the workspace.</p>

          <form className="mt-7 space-y-5" onSubmit={submit}>
            <div>
              <Label htmlFor="username" className="text-xs uppercase tracking-wider text-slate-500">Username</Label>
              <Input
                data-testid="login-username"
                id="username" value={username}
                onChange={(e) => setU(e.target.value)}
                className="h-12 mt-2 rounded-xl bg-white/90 text-base"
                autoComplete="username"
              />
            </div>
            <div>
              <Label htmlFor="password" className="text-xs uppercase tracking-wider text-slate-500">Password</Label>
              <Input
                data-testid="login-password"
                id="password" type="password" value={password}
                onChange={(e) => setP(e.target.value)}
                className="h-12 mt-2 rounded-xl bg-white/90 text-base"
                autoComplete="current-password"
              />
            </div>
            <Button
              data-testid="login-submit"
              disabled={loading}
              type="submit"
              className="w-full h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-base"
            >
              <LogIn className="mr-2" size={18}/>
              {loading ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
              Powered by <span className="text-indigo-600 font-semibold">NXTron Technologies</span>
            </div>
          </div>

          <div className="md:hidden mt-6 space-y-2">
            {demoUsers.map((u) => (
              <button key={u.username}
                onClick={() => quickLogin(u)}
                className={`w-full text-left px-3 py-2 rounded-lg border ${u.color}`}>
                <span className="text-sm font-medium">{u.label}</span>
                <span className="text-xs opacity-70 ml-2 font-mono">{u.username} / {u.password}</span>
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
