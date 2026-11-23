import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getAdminAlerts } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme";
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Coins,
  Globe,
  Globe2,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Settings,
  Shapes,
  Share2,
  SlidersHorizontal,
  Store,
  TicketPercent,
  Layers,
  Crown,
  Webhook,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { useSiteContent } from "@/lib/use-site-content";

const NAV_GROUPS = [
  {
    label: "Shop",
    items: [
      { to: "/admin", label: "Dashboard", icon: LayoutDashboard },
      { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
      { to: "/admin/products", label: "Products", icon: Boxes },
      { to: "/admin/inhouse-products", label: "In-house products", icon: Store },
      { to: "/admin/categories", label: "Categories", icon: Shapes },
      { to: "/admin/orders", label: "Orders", icon: ReceiptText },
      { to: "/admin/history", label: "Payment history", icon: Coins },
      { to: "/admin/coupons", label: "Coupons", icon: TicketPercent },
      { to: "/admin/bulk-discount", label: "Bulk discount", icon: Layers },
      { to: "/admin/vip-products", label: "VIP Product First", icon: Crown },
      { to: "/admin/support", label: "Support", icon: LifeBuoy },
    ],
  },
  {
    label: "EPS Payment Forwarding",
    items: [
      { to: "/admin/forwarding", label: "Overview", icon: Share2 },
      { to: "/admin/forwarding/websites", label: "Connected Websites", icon: Globe2 },
      { to: "/admin/forwarding/transactions", label: "Forwarded Transactions", icon: ArrowLeftRight },
      { to: "/admin/forwarding/ipn-logs", label: "IPN Logs", icon: Inbox },
      { to: "/admin/forwarding/webhook-logs", label: "Webhook Logs", icon: Webhook },
      { to: "/admin/forwarding/settings", label: "Forwarding Settings", icon: SlidersHorizontal },
    ],
  },
  {
    label: "Configuration",
    items: [
      { to: "/admin/site", label: "Website", icon: Globe },
      { to: "/admin/currency", label: "Currency", icon: Coins },
      { to: "/admin/settings", label: "Settings", icon: Settings },
    ],
  },
] as const;

export function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [orderAlerts, setOrderAlerts] = useState(0);
  const [supportAlerts, setSupportAlerts] = useState(0);
  const fetchAlerts = useServerFn(getAdminAlerts);
  const { v } = useSiteContent();
  const brandLogo = v("site_brand_logo");
  const brandName = v("site_brand_name") || "lovableCredit.com";

  useEffect(() => {
    setCollapsed(localStorage.getItem("qorix-admin-rail") === "collapsed");
  }, []);

  useEffect(() => {
    let active = true;

    let lastOrders = -1;
    let lastTickets = -1;
    async function loadAlerts() {
      try {
        const r = await fetchAlerts();
        if (!active) return;
        if (lastOrders >= 0 && r.orders > lastOrders) toast.info("New order received", { description: `${r.orders} order(s) need attention` });
        if (lastTickets >= 0 && r.tickets > lastTickets) toast.info("New support ticket", { description: `${r.tickets} open ticket(s)` });
        lastOrders = r.orders;
        lastTickets = r.tickets;
        setOrderAlerts(r.orders);
        setSupportAlerts(r.tickets);
      } catch {
        /* ignore */
      }
    }

    void loadAlerts();
    const channel = supabase
      .channel("admin-navigation-alerts")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => void loadAlerts())
      .on("postgres_changes", { event: "*", schema: "public", table: "support_tickets" }, () => void loadAlerts())
      .subscribe();

    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void loadAlerts(); }, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, []);

  function toggleRail() {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileOpen((o) => !o);
      return;
    }
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem("qorix-admin-rail", next ? "collapsed" : "expanded");
      return next;
    });
  }

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/admin", replace: true });
  }

  const labelCls = collapsed ? "lg:hidden" : "";

  return (
    <div className="admin-theme flex min-h-dvh min-w-0 overflow-x-clip">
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
          <BrandLogo
            src={brandLogo}
            name={brandName}
            className={cn(
              "h-auto max-h-12 w-full shrink-0 rounded-lg object-contain",
              collapsed && "lg:size-11 lg:max-h-none lg:w-auto",
            )}
            textClassName={collapsed ? "text-base" : "text-xl"}
          />
        </div>

        <nav className={cn("flex flex-1 flex-col gap-1 overflow-y-auto px-3 pb-4", collapsed && "lg:px-2")}>
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mb-1">
              <p
                className={cn(
                  "px-3 pb-1 pt-4 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-muted-foreground/70",
                  labelCls,
                )}
              >
                {group.label}
              </p>
              {collapsed && <div className="my-2 hidden h-px bg-sidebar-border lg:block" />}
              {group.items.map((item) => {
                const alertCount = item.to === "/admin/orders"
                  ? orderAlerts
                  : item.to === "/admin/support"
                    ? supportAlerts
                    : 0;
                const alertLabel = alertCount > 99 ? "99+" : String(alertCount);

                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    activeOptions={{ exact: item.to === "/admin" }}
                    title={alertCount > 0 ? `${item.label}: ${alertCount} need attention` : item.label}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "relative flex items-center justify-start gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      collapsed && "lg:justify-center",
                    )}
                    activeProps={{ className: "admin-rail-active text-foreground hover:text-foreground" }}
                  >
                    <span className="relative shrink-0">
                      <item.icon className="size-[1.15rem]" />
                      {alertCount > 0 && (
                        <span className="absolute -right-1 -top-1 size-2 animate-pulse rounded-full bg-destructive ring-2 ring-sidebar" />
                      )}
                    </span>
                    <span className={labelCls}>{item.label}</span>
                    {alertCount > 0 && (
                      <span
                        aria-label={`${alertCount} ${item.label.toLowerCase()} need attention`}
                        className={cn(
                          "ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 py-0.5 text-[0.65rem] font-extrabold leading-none text-destructive-foreground shadow-sm",
                          collapsed && "lg:absolute lg:right-0.5 lg:top-0.5 lg:min-w-4 lg:px-1 lg:py-0.5 lg:text-[0.55rem]",
                        )}
                      >
                        {alertLabel}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={cn("mt-auto border-t border-sidebar-border px-3 py-3", collapsed && "lg:px-2")}>
          <Link
            to="/"
            className={cn(
              "flex w-full items-center justify-start gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              collapsed && "lg:justify-center",
            )}
          >
            <Store className="size-[1.15rem] shrink-0" />
            <span className={labelCls}>View store</span>
          </Link>
          <button
            onClick={signOut}
            className={cn(
              "flex w-full items-center justify-start gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              collapsed && "lg:justify-center",
            )}
          >
            <LogOut className="size-[1.15rem] shrink-0" />
            <span className={labelCls}>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border/70 bg-sidebar/95 px-3 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-sidebar/80 sm:px-4 lg:px-6">
          <button
            onClick={toggleRail}
            aria-label={collapsed ? "Expand menu" : "Collapse menu"}
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
          <span className="min-w-0 truncate text-sm font-bold tracking-tight sm:text-base">{title}</span>
          <div className="flex min-w-0 items-center justify-end gap-2 [&_button]:shrink-0">
            <ThemeToggle />
            {actions}
          </div>
        </header>

        <div className="grid grid-cols-1 items-end gap-3 px-4 pt-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:pt-8 lg:px-8">
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl">{title}</h1>
            <p className="mt-1 text-sm text-muted-foreground lg:text-base">
              {subtitle ?? "Manage your storefront"}
            </p>
          </div>
          <span className="hidden shrink-0 items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1.5 text-xs text-muted-foreground sm:flex">
            <span className="size-1.5 rounded-full bg-success" /> Systems online
          </span>
        </div>

        <main className="min-w-0 px-3 pb-10 pt-5 sm:px-4 sm:pt-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

export function money(n: unknown) {
  return `$${Number(n ?? 0).toFixed(2)}`;
}

export function AdminPanel({
  title,
  action,
  className,
  children,
}: {
  title?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("admin-panel min-w-0 overflow-hidden rounded-xl", className)}>
      {(title || action) && (
        <div className="grid min-w-0 grid-cols-1 items-center gap-3 border-b border-border/70 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-5">
          {title && <h2 className="text-base font-bold tracking-tight">{title}</h2>}
          {action && <div className="min-w-0 max-w-full sm:ml-auto">{action}</div>}
        </div>
      )}
      <div className="min-w-0 p-3.5 sm:p-5">{children}</div>
    </section>
  );
}
