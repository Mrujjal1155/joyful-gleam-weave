import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import {
  LifeBuoy,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Package,
  ReceiptText,
  ShoppingCart,
  Store,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme";
import { BrandLogo } from "@/components/BrandLogo";
import { useSiteContent } from "@/lib/use-site-content";

export type AccountTab = "orders" | "support";

const LINKS = [
  { to: "/track", label: "Track order", icon: Package },
  { to: "/cart", label: "Cart", icon: ShoppingCart },
  { to: "/store", label: "Browse products", icon: Store },
] as const;

export function AccountShell({
  title,
  subtitle,
  actions,
  tab,
  onTab,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  tab?: AccountTab;
  onTab?: (tab: AccountTab) => void;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { v } = useSiteContent();
  const brandLogo = v("site_brand_logo");
  const brandName = v("site_brand_name") || "lovableCredit.com";

  useEffect(() => {
    setCollapsed(localStorage.getItem("lc-account-rail") === "collapsed");
  }, []);

  function toggleRail() {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileOpen((o) => !o);
      return;
    }
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem("lc-account-rail", next ? "collapsed" : "expanded");
      return next;
    });
  }

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
  }

  const labelCls = collapsed ? "lg:hidden" : "";
  const itemCls =
    "flex w-full items-center justify-start gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";

  return (
    <div className="admin-theme flex min-h-screen overflow-x-hidden">
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
        />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[15.5rem] shrink-0 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar transition-transform duration-200 lg:static lg:translate-x-0 lg:transition-[width]",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
          collapsed ? "lg:w-[4.25rem]" : "lg:w-[15.5rem]",
        )}
      >
        <div className={cn("flex items-center px-5 py-5", collapsed && "lg:justify-center lg:px-3")}>
          <Link to="/" className="w-full">
            <BrandLogo
              src={brandLogo}
              name={brandName}
              className={cn(
                "h-auto max-h-12 w-full shrink-0 rounded-lg object-contain",
                collapsed && "lg:size-11 lg:max-h-none lg:w-auto",
              )}
              textClassName={collapsed ? "text-base" : "text-xl"}
            />
          </Link>
        </div>

        <nav className={cn("flex flex-1 flex-col gap-1 overflow-y-auto px-3 pb-4", collapsed && "lg:px-2")}>
          <p
            className={cn(
              "px-3 pb-1 pt-4 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-muted-foreground/70",
              labelCls,
            )}
          >
            My account
          </p>
          {collapsed && <div className="my-2 hidden h-px bg-sidebar-border lg:block" />}
          <button
            type="button"
            title="My orders"
            onClick={() => {
              onTab?.("orders");
              setMobileOpen(false);
            }}
            className={cn(
              itemCls,
              collapsed && "lg:justify-center",
              tab === "orders" && "admin-rail-active text-foreground hover:text-foreground",
            )}
          >
            <ReceiptText className="size-[1.15rem] shrink-0" />
            <span className={labelCls}>My orders</span>
          </button>
          <button
            type="button"
            title="Support tickets"
            onClick={() => {
              onTab?.("support");
              setMobileOpen(false);
            }}
            className={cn(
              itemCls,
              collapsed && "lg:justify-center",
              tab === "support" && "admin-rail-active text-foreground hover:text-foreground",
            )}
          >
            <LifeBuoy className="size-[1.15rem] shrink-0" />
            <span className={labelCls}>Support tickets</span>
          </button>

          <p
            className={cn(
              "px-3 pb-1 pt-4 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-muted-foreground/70",
              labelCls,
            )}
          >
            Shop
          </p>
          {collapsed && <div className="my-2 hidden h-px bg-sidebar-border lg:block" />}
          {LINKS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              title={item.label}
              onClick={() => setMobileOpen(false)}
              className={cn(itemCls, collapsed && "lg:justify-center")}
              activeProps={{ className: "admin-rail-active text-foreground hover:text-foreground" }}
            >
              <item.icon className="size-[1.15rem] shrink-0" />
              <span className={labelCls}>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className={cn("mt-auto border-t border-sidebar-border px-3 py-3", collapsed && "lg:px-2")}>
          <Link to="/" className={cn(itemCls, collapsed && "lg:justify-center")}>
            <Store className="size-[1.15rem] shrink-0" />
            <span className={labelCls}>Back to home</span>
          </Link>
          <button onClick={signOut} className={cn(itemCls, collapsed && "lg:justify-center")}>
            <LogOut className="size-[1.15rem] shrink-0" />
            <span className={labelCls}>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-border/70 bg-sidebar/95 px-3 py-3 backdrop-blur supports-[backdrop-filter]:bg-sidebar/80 sm:px-4 lg:px-6">
          <button
            onClick={toggleRail}
            aria-label={collapsed ? "Expand menu" : "Collapse menu"}
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
          <span className="min-w-0 truncate text-sm font-bold tracking-tight sm:text-base">{title}</span>
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 [&_button]:shrink-0">
            <ThemeToggle />
            {actions}
          </div>
        </header>

        <div className="flex flex-wrap items-end justify-between gap-3 px-4 pt-6 sm:pt-8 lg:px-8">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground lg:text-base">{subtitle}</p>}
          </div>
        </div>

        <main className="min-w-0 px-3 pb-10 pt-6 sm:px-4 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
