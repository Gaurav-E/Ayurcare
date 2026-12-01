import { useQuery } from "@tanstack/react-query";
import { Leaf, LogOut, Menu, ShoppingCart, User as UserIcon, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { Cart, Role } from "../lib/types";
import { cx } from "./ui";

const NAV: Record<Role | "GUEST", { to: string; label: string }[]> = {
  GUEST: [
    { to: "/assessment", label: "Dosha test" },
    { to: "/doctors", label: "Doctors" },
    { to: "/shop", label: "Shop" },
    { to: "/remedies", label: "Remedies" },
    { to: "/community", label: "Community" },
    { to: "/learn", label: "Learn" },
  ],
  PATIENT: [
    { to: "/dashboard", label: "Dashboard" },
    { to: "/assessment", label: "Dosha test" },
    { to: "/wellness", label: "Diet & yoga" },
    { to: "/doctors", label: "Doctors" },
    { to: "/appointments", label: "Appointments" },
    { to: "/shop", label: "Shop" },
    { to: "/community", label: "Community" },
  ],
  DOCTOR: [
    { to: "/dashboard", label: "Dashboard" },
    { to: "/appointments", label: "Appointments" },
    { to: "/doctor/slots", label: "Availability" },
    { to: "/doctor/patients", label: "Patients" },
    { to: "/doctor/articles", label: "My articles" },
    { to: "/community", label: "Community" },
  ],
  ADMIN: [
    { to: "/dashboard", label: "Overview" },
    { to: "/admin/users", label: "Users" },
    { to: "/admin/products", label: "Products" },
    { to: "/admin/orders", label: "Orders" },
    { to: "/admin/sales", label: "Sales" },
    { to: "/admin/content", label: "Content" },
    { to: "/admin/moderation", label: "Moderation" },
    { to: "/admin/feedback", label: "Feedback" },
    { to: "/admin/model", label: "ML model" },
  ],
};

function CartLink() {
  const { data } = useQuery({ queryKey: ["cart"], queryFn: () => api.get<Cart>("/cart") });
  return (
    <Link to="/cart" className="relative rounded-lg p-2 text-stone-700 hover:bg-stone-100" aria-label="Cart">
      <ShoppingCart className="size-5" />
      {!!data?.count && (
        <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-saffron-500 text-[11px] font-semibold text-white">{data.count}</span>
      )}
    </Link>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const links = NAV[user?.role ?? "GUEST"];

  const navCls = ({ isActive }: { isActive: boolean }) =>
    cx("rounded-lg px-3 py-2 text-sm font-medium transition-colors", isActive ? "bg-leaf-100 text-leaf-800" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900");

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4">
          <Link to="/" className="flex items-center gap-2 font-display text-xl font-semibold text-leaf-800">
            <Leaf className="size-6 text-leaf-600" /> AyurCare
          </Link>
          <nav className="ml-4 hidden items-center gap-1 lg:flex">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className={navCls}>
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {user?.role === "PATIENT" && <CartLink />}
            {user ? (
              <>
                <Link to="/profile" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-stone-100">
                  <span className="grid size-8 place-items-center rounded-full bg-leaf-100 font-semibold text-leaf-800">
                    {user.firstName[0]}
                    {user.lastName[0]}
                  </span>
                  <span className="hidden sm:inline">{user.firstName}</span>
                </Link>
                <button
                  onClick={async () => {
                    await logout();
                    navigate("/");
                  }}
                  className="rounded-lg p-2 text-stone-600 hover:bg-stone-100"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="size-5" />
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100">
                  Sign in
                </Link>
                <Link to="/register" className="rounded-lg bg-leaf-600 px-3 py-2 text-sm font-medium text-white hover:bg-leaf-700">
                  Get started
                </Link>
              </>
            )}
            <button className="rounded-lg p-2 lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {open && (
          <nav className="flex flex-col gap-1 border-t border-stone-200 px-4 py-3 lg:hidden" onClick={() => setOpen(false)}>
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className={navCls}>
                {l.label}
              </NavLink>
            ))}
            {user && (
              <NavLink to="/profile" className={navCls}>
                <UserIcon className="mr-1 inline size-4" /> Profile
              </NavLink>
            )}
          </nav>
        )}
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">
        <Outlet />
      </main>
      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-stone-500">
          <p>© {new Date().getFullYear()} AyurCare. Wellness guidance, not a substitute for medical advice.</p>
          <div className="flex gap-4">
            <Link to="/learn" className="hover:text-stone-800">Learn</Link>
            <Link to="/about-model" className="hover:text-stone-800">How the dosha model works</Link>
            {user?.role === "PATIENT" && <Link to="/feedback" className="hover:text-stone-800">Feedback</Link>}
          </div>
        </div>
      </footer>
    </div>
  );
}
