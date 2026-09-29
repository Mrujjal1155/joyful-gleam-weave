import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type CartItem = {
  id: string;
  name: string;
  price: number;
  image_url?: string | null;
  qty: number;
};

type CartValue = {
  items: CartItem[];
  count: number;
  subtotal: number;
  add: (item: Omit<CartItem, "qty">, qty?: number) => void;
  setQty: (id: string, qty: number) => void;
  remove: (id: string) => void;
  clear: () => void;
};

const KEY = "lc_cart_v1";
const CartContext = createContext<CartValue | null>(null);

function read(): CartItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((i) => i && typeof i.id === "string").map((i) => ({
      id: String(i.id),
      name: String(i.name ?? ""),
      price: Number(i.price ?? 0),
      image_url: i.image_url ?? null,
      qty: Math.max(1, Math.min(10000, Number(i.qty ?? 1) || 1)),
    }));
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    setItems(read());
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setItems(read());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const persist = useCallback((next: CartItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable — cart stays in memory */
    }
  }, []);

  const value = useMemo<CartValue>(() => {
    return {
      items,
      count: items.reduce((n, i) => n + i.qty, 0),
      subtotal: Math.round(items.reduce((n, i) => n + i.price * i.qty, 0) * 100) / 100,
      add: (item, qty = 1) => {
        const existing = items.find((i) => i.id === item.id);
        const next = existing
          ? items.map((i) => (i.id === item.id ? { ...i, qty: Math.min(10000, i.qty + qty) } : i))
          : [...items, { ...item, qty: Math.max(1, Math.min(10000, qty)) }];
        persist(next);
      },
      setQty: (id, qty) =>
        persist(items.map((i) => (i.id === id ? { ...i, qty: Math.max(1, Math.min(10000, qty)) } : i))),
      remove: (id) => persist(items.filter((i) => i.id !== id)),
      clear: () => persist([]),
    };
  }, [items, persist]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
