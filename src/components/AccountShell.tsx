import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Package,
  ReceiptText,
  ShoppingCart,
  Store,
  Sun,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useTheme } from "@/components/theme";
import { BrandLogo } from "@/components/BrandLogo";
import { useSiteContent } from "@/lib/use-site-content";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

export type AccountTab = "orders" | "support";

type NavLink = { label: string; to: string; icon: typeof Store };
const SHOP_LINKS: NavLink[] = [
  { label: "Track order", to: "/track", icon: Package },
  { label: "Cart", to: "/cart", icon: ShoppingCart },
  { label: "Browse products", to: "/store", icon: Store },
];

function SidebarContent({
  tab,
  onTab,
  onNavigate,
  brandLogo,
  brandName,
}: {
  tab?: AccountTab | undefined;
  onTab?: ((tab: AccountTab) => void) | undefined;
  onNavigate?: (() => void) | undefined;
  brandLogo?: string | null | undefined;
  brandName: string;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const itemCls = (active: boolean) =>
    cn(
      "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
      active
        ? "bg-primary/10 text-primary"
        : "text-muted-foreground hover:bg-accent hover:text-foreground",
    );

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-4">
        <BrandLogo
          src={brandLogo}
          name={brandName}
          className="h-8 w-8 shrink-0 rounded-lg object-contain"
          textClassName="text-xs"
        />
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">My Account</div>
          <div className="truncate text-[11px] text-muted-foreground">{brandName}</div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        <p className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
          Account
        </p>
        <button type="button" onClick={() => { onTab?.("orders"); onNavigate?.(); }} className={itemCls(tab === "orders")}>
          <ReceiptText className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate text-left">My orders</span>
        </button>
        <button type="button" onClick={() => { onTab?.("support"); onNavigate?.(); }} className={itemCls(tab === "support")}>
          <LifeBuoy className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate text-left">Support tickets</span>
        </button>

        <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/70">
          Shop
        </p>
        {SHOP_LINKS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={itemCls(pathname.startsWith(item.to))}
          >
            <item.icon className="h-4 w-4 shrink-0" />
            <span className="flex-1 truncate">{item.label}</span>
          </Link>
        ))}
        <Link to="/" onClick={onNavigate} className={itemCls(false)}>
          <Store className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate">Back to home</span>
        </Link>
      </nav>
    </div>
  );
}

export function AccountShell({
  title,
  subtitle,
  actions,
  tab,
  onTab,
  userEmail,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  tab?: AccountTab;
  onTab?: (tab: AccountTab) => void;
  userEmail?: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const { v } = useSiteContent();
  const brandLogo = v("site_brand_logo");
  const brandName = v("site_brand_name") || "lovableCredit.com";
  const email = userEmail ?? subtitle ?? "";
  const initial = (email?.[0] ?? "A").toUpperCase();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
  }

  return (
    <div className="flex min-h-screen bg-muted/30 text-foreground">
      <aside className="hidden w-64 shrink-0 border-r border-border bg-card lg:block">
        <SidebarContent tab={tab} onTab={onTab} brandLogo={brandLogo} brandName={brandName} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/80 px-3 backdrop-blur sm:px-6">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <SidebarContent
                tab={tab}
                onTab={onTab}
                onNavigate={() => setMobileOpen(false)}
                brandLogo={brandLogo}
                brandName={brandName}
              />
            </SheetContent>
          </Sheet>
          <h1 className="truncate text-base font-semibold sm:text-lg">{title}</h1>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <Button variant="ghost" size="icon" aria-label="Theme" onClick={toggle}>
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            {actions}
            {email && (
              <div className="hidden items-center gap-2 rounded-full border border-border bg-card px-2 py-1 sm:flex">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {initial}
                </span>
                <span className="max-w-[160px] truncate text-xs text-muted-foreground">{email}</span>
              </div>
            )}
            <Button variant="ghost" size="icon" aria-label="Sign out" onClick={signOut}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
