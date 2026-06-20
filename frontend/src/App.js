import React from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/lib/auth";
import { Toaster } from "@/components/ui/sonner";

import Login from "@/pages/Login";
import AppShell from "@/pages/AppShell";
import Dashboard from "@/pages/Dashboard";
import Products from "@/pages/Products";
import Categories from "@/pages/Categories";
import Customers from "@/pages/Customers";
import Suppliers from "@/pages/Suppliers";
import Purchases from "@/pages/Purchases";
import POS from "@/pages/POS";
import Sales from "@/pages/Sales";
import Inventory from "@/pages/Inventory";
import Accounting from "@/pages/Accounting";
import Reports from "@/pages/Reports";
import Settings from "@/pages/Settings";
import Users from "@/pages/Users";
import InvoiceView from "@/pages/InvoiceView";

const RequireAuth = ({ children, roles }) => {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) return <Navigate to="/login" state={{ from: loc }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
};

const App = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/invoice/:id" element={<RequireAuth><InvoiceView /></RequireAuth>} />
          <Route path="/" element={<RequireAuth><AppShell /></RequireAuth>}>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<RequireAuth roles={["admin","store_manager"]}><Products/></RequireAuth>} />
            <Route path="categories" element={<RequireAuth roles={["admin","store_manager"]}><Categories/></RequireAuth>} />
            <Route path="customers" element={<Customers/>} />
            <Route path="suppliers" element={<RequireAuth roles={["admin","store_manager"]}><Suppliers/></RequireAuth>} />
            <Route path="purchases" element={<RequireAuth roles={["admin","store_manager"]}><Purchases/></RequireAuth>} />
            <Route path="pos" element={<RequireAuth roles={["admin","sales_person"]}><POS/></RequireAuth>} />
            <Route path="sales" element={<Sales/>} />
            <Route path="inventory" element={<RequireAuth roles={["admin","store_manager"]}><Inventory/></RequireAuth>} />
            <Route path="accounting" element={<RequireAuth roles={["admin"]}><Accounting/></RequireAuth>} />
            <Route path="reports" element={<RequireAuth roles={["admin","store_manager"]}><Reports/></RequireAuth>} />
            <Route path="users" element={<RequireAuth roles={["admin"]}><Users/></RequireAuth>} />
            <Route path="settings" element={<RequireAuth roles={["admin"]}><Settings/></RequireAuth>} />
          </Route>
        </Routes>
        <Toaster position="top-right" richColors />
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
