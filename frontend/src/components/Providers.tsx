"use client";

import { useEffect, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAppStore } from "@/lib/store";
import { api, SERVICE_OFFLINE_MESSAGE, isServiceOfflineError } from "@/lib/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import Sidebar from "./Sidebar";
import { Menu, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "./ThemeToggle";
import { LanguageToggle } from "./LanguageToggle";

// Create QueryClient
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export function Providers({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    user,
    theme,
    language,
    setCustomers,
    setVendors,
    setProducts,
    setSales,
    setPurchasesPT,
    setPurchasesNonPT,
    role,
  } = useAppStore();
  const [mounted, setMounted] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [serviceOffline, setServiceOffline] = useState(false);

  // Sync theme class on mount/change
  useEffect(() => {
    setMounted(true);
    const root = document.documentElement;
    root.lang = language;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme, language]);

  // Auth Routing Guard
  useEffect(() => {
    if (mounted) {
      const isRegisterAllowed = process.env.NEXT_PUBLIC_ALLOW_REGISTRATION === "true";
      const isPublicPage = pathname === "/login" || (pathname === "/register" && isRegisterAllowed);

      if (pathname === "/register" && !isRegisterAllowed) {
        router.push("/login");
        return;
      }

      if (!user && !isPublicPage) {
        router.push("/login");
      } else if (user && isPublicPage) {
        router.push("/");
      }
    }
  }, [user, pathname, router, mounted]);

  // Sync Live Database Data
  const fetchInitialData = useCallback(async () => {
    if (!mounted || !user) return;
    try {
      const salesYear = role === "admin" ? String(new Date().getFullYear()) : undefined;
      const [custs, vends, prods, salesList] = await Promise.all([
        api.customers.list(),
        api.vendors.list(),
        api.products.list(),
        api.sales.list(undefined, undefined, salesYear),
      ]);
      setCustomers(custs);
      setVendors(vends);
      setProducts(prods);
      setSales(salesList);

      if (role === "master" || role === "db_admin") {
        const [ptList, nonPtList] = await Promise.all([
          api.purchases.listPT(),
          api.purchases.listNonPT(),
        ]);
        setPurchasesPT(ptList);
        setPurchasesNonPT(nonPtList);
      }
      setServiceOffline(false);
    } catch (err) {
      if (isServiceOfflineError(err)) {
        setServiceOffline(true);
      }
    }
  }, [user, role, mounted, setCustomers, setVendors, setProducts, setSales, setPurchasesPT, setPurchasesNonPT]);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  if (!mounted) {
    // Avoid hydration flashing
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-zinc-800 dark:border-zinc-200 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const isPublicPage = pathname === "/login" || pathname === "/register";
  const isPrintPage = pathname.startsWith("/sales/print") || pathname.startsWith("/purchases/print");

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        {isPublicPage || isPrintPage ? (
          children
        ) : (
          <div className="flex h-screen overflow-hidden bg-background">
            {/* Mobile backdrop */}
            {mobileSidebarOpen && (
              <div
                className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-45 md:hidden"
                onClick={() => setMobileSidebarOpen(false)}
              />
            )}

            <Sidebar mobileOpen={mobileSidebarOpen} onMobileClose={() => setMobileSidebarOpen(false)} />

            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
              {/* Mobile Top Header */}
              <header className="flex md:hidden items-center justify-between px-6 py-4 bg-sidebar-bg border-b border-sidebar-border z-20">
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    onClick={() => setMobileSidebarOpen(true)}
                  >
                    <Menu className="w-5 h-5" />
                  </Button>
                  <div className="flex items-center gap-2 select-none">
                    <div className="w-8 h-8 rounded-lg bg-zinc-950 dark:bg-zinc-50 flex items-center justify-center text-zinc-50 dark:text-zinc-950 font-bold text-base border border-zinc-200 dark:border-zinc-800">
                      S
                    </div>
                    <span className="font-bold text-sm text-zinc-900 dark:text-zinc-50 tracking-tight">
                      SLP ERP
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <LanguageToggle />
                  <ThemeToggle />
                </div>
              </header>

              <main className="flex-1 overflow-y-auto bg-background p-4 sm:p-6 lg:p-10 relative">
                {serviceOffline && (
                  <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
                    <div className="flex items-center gap-2">
                      <WifiOff className="w-4 h-4 shrink-0" />
                      <span>{SERVICE_OFFLINE_MESSAGE}</span>
                    </div>
                    <Button variant="outline" size="xs" onClick={fetchInitialData}>
                      Retry
                    </Button>
                  </div>
                )}
                {children}
              </main>
            </div>
          </div>
        )}
      </TooltipProvider>
    </QueryClientProvider>
  );
}
export default Providers;
