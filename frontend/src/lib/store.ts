import { create } from "zustand";

// Core Types matching API_INTEGRATION.md
export interface Customer {
  customer_id: string;
  customer: string;
  npwp_ktp: string;
  address: string;
  city: string;
  is_active?: boolean;
}

export interface Product {
  kode_product: string;
  nama_product: string;
  kemasan_kg: number;
  unit: string;
  warehouse_stock?: number;
  calculated_stock?: number;
}

export interface Sale {
  kode_unik: string;
  sumber?: string;
  tgl: string;
  no_sj_inv: string;
  id: string; // Customer ID
  customer: string; // Customer Name
  no_urut: number;
  kode_barang: string;
  barang: string;
  satuan_kemasan: number;
  qty_kg: number;
  harga_exc: number | null;
  harga_inc: number | null;
  total_include: number;
  nilai_lain: number | null;
  ppn: number | null;
  tempo: number;
  jatuh_tempo: string;
  tgl_bayar_1: string | null;
  nilai_bayar_1: number | null;
  sisa: number;
  terbayar: number;
  status_tempo: string; // e.g. "Lunas" | "Belum Lunas"
  bagi_hasil: string | null;
  npwp: string | null;
  catatan: string | null;
  catatan2: string | null;
  fp: string; // "T" or "F" or null
  is_pt?: boolean;
}

export interface GoodsReceiveNote {
  id: string;
  pembelian_id: string | null;
  beli_non_pt_id: string | null;
  kode_barang: string | null;
  barang: string | null;
  tgl_terima: string;
  qty_terima_kg: number;
  note: string | null;
  created_at?: string;
}

export interface Purchase {
  kode_unik: string;
  tgl_terima_barang: string;
  tgl_bayar: string;
  tgl_po: string;
  no_po: string;
  vendor_id?: string;
  vendor: string;
  no_urut: number;
  kode_barang: string;
  barang: string;
  qty_kg: number;
  qty_terima_kg: number;
  dpp: number;
  harga: number;
  total: number;
  note: string | null;
  jual: number | null;
  total_jual: number | null;
  untung: number | null;
  persen: number | null;
  coa_halal?: string; // Optional field for non-pt
  goods_receive_notes?: GoodsReceiveNote[];
}

export interface BankStatement {
  id: string;
  period_month: string;
  tanggal_terima?: string | null;
  tanggal: string;
  keterangan: string;
  masuk?: number | null;
  keluar?: number | null;
  account?: string | null; // "AR" | "AP" | "Biaya" | "Biaya PS" | "CB" | "Komisi"
  saldo?: number | null;
  no_invoice?: string | null;
  suggested_invoice?: string | null;
  suggested_customer?: string | null;
  confidence_score?: number | null;
  created_at?: string;
}

export interface Vendor {
  vendor_id: string;
  vendor: string;
  npwp_ktp: string;
  address: string;
  city: string;
}

interface User {
  email: string;
  id: string;
}

interface AppState {
  // Theme & UI state
  theme: "light" | "dark";
  sidebarCollapsed: boolean;
  language: "en" | "id";
  toggleTheme: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setLanguage: (lang: "en" | "id") => void;
  toggleLanguage: () => void;

  // Auth State
  user: User | null;
  role: "admin" | "master" | "db_admin" | "pending";
  session: any;
  setAuth: (user: User | null, role: "admin" | "master" | "db_admin" | "pending", session?: any) => void;
  logout: () => void;

  // Data Lists (in-memory cache hydrated from backend API)
  customers: Customer[];
  vendors: Vendor[];
  products: Product[];
  sales: Sale[];
  purchasesPT: Purchase[];
  purchasesNonPT: Purchase[];
  goodsReceiveNotes: GoodsReceiveNote[];

  // CRUD actions for Customer
  addCustomer: (cust: Customer) => void;
  updateCustomer: (id: string, cust: Partial<Customer>) => void;
  deleteCustomer: (id: string) => void;

  // CRUD actions for Vendor
  addVendor: (vendor: Vendor) => void;
  updateVendor: (id: string, vendor: Partial<Vendor>) => void;
  deleteVendor: (id: string) => void;

  // CRUD actions for Product
  addProduct: (prod: Product) => void;
  updateProduct: (code: string, prod: Partial<Product>) => void;
  deleteProduct: (code: string) => void;

  // CRUD actions for Sale
  addSale: (sale: Sale) => void;
  updateSale: (code: string, sale: Partial<Sale>) => void;
  deleteSale: (code: string) => void;

  // CRUD actions for Purchases
  addPurchasePT: (p: Purchase) => void;
  updatePurchasePT: (code: string, p: Partial<Purchase>) => void;
  deletePurchasePT: (code: string) => void;
  addPurchaseNonPT: (p: Purchase) => void;
  updatePurchaseNonPT: (code: string, p: Partial<Purchase>) => void;
  deletePurchaseNonPT: (code: string) => void;

  // CRUD actions for Goods Receive Notes
  addGoodsReceiveNote: (grn: GoodsReceiveNote) => void;
  updateGoodsReceiveNote: (id: string, grn: Partial<GoodsReceiveNote>) => void;
  deleteGoodsReceiveNote: (id: string) => void;

  // Global State Setters for synchronization
  setCustomers: (customers: Customer[]) => void;
  setVendors: (vendors: Vendor[]) => void;
  setProducts: (products: Product[]) => void;
  setSales: (sales: Sale[]) => void;
  setPurchasesPT: (purchases: Purchase[]) => void;
  setPurchasesNonPT: (purchases: Purchase[]) => void;
  setGoodsReceiveNotes: (grns: GoodsReceiveNote[]) => void;
}

const getLocalStorage = (key: string, fallback: any) => {
  if (typeof window === "undefined") return fallback;
  try {
    const item = window.localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
};

const setLocalStorage = (key: string, value: any) => {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota/access errors
    }
  }
};

export const useAppStore = create<AppState>((set, get) => ({
  // Theme & UI States
  theme: getLocalStorage("slp_theme", "light"),
  sidebarCollapsed: false,
  language: getLocalStorage("slp_language", "id") as "en" | "id",
  toggleTheme: () => {
    const nextTheme = get().theme === "light" ? "dark" : "light";
    set({ theme: nextTheme });
    setLocalStorage("slp_theme", nextTheme);
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      if (nextTheme === "dark") {
        root.classList.add("dark");
      } else {
        root.classList.remove("dark");
      }
    }
  },
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setLanguage: (lang) => {
    set({ language: lang });
    setLocalStorage("slp_language", lang);
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  },
  toggleLanguage: () => {
    const nextLang = get().language === "en" ? "id" : "en";
    set({ language: nextLang });
    setLocalStorage("slp_language", nextLang);
    if (typeof document !== "undefined") {
      document.documentElement.lang = nextLang;
    }
  },

  // Auth State
  user: getLocalStorage("slp_user", null),
  role: getLocalStorage("slp_role", "pending") as "admin" | "master" | "db_admin" | "pending",
  session: null,
  setAuth: (user, role, session = null) => {
    set({ user, role, session });
    setLocalStorage("slp_user", user);
    setLocalStorage("slp_role", role);
  },
  logout: () => {
    set({
      user: null,
      role: "pending",
      session: null,
      customers: [],
      vendors: [],
      products: [],
      sales: [],
      purchasesPT: [],
      purchasesNonPT: [],
      goodsReceiveNotes: [],
    });
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("slp_user");
      window.localStorage.removeItem("slp_role");
      window.localStorage.removeItem("slp_mock_mode");
    }
  },

  // Core lists (in-memory only, populated from backend API)
  customers: [],
  vendors: [],
  products: [],
  sales: [],
  purchasesPT: [],
  purchasesNonPT: [],
  goodsReceiveNotes: [],

  // Customer Actions
  addCustomer: (cust) => set({ customers: [...get().customers, cust] }),
  updateCustomer: (id, updatedFields) =>
    set({
      customers: get().customers.map((c) =>
        c.customer_id === id ? { ...c, ...updatedFields } : c
      ),
    }),
  deleteCustomer: (id) =>
    set({ customers: get().customers.filter((c) => c.customer_id !== id) }),

  // Vendor Actions
  addVendor: (v) => set({ vendors: [...get().vendors, v] }),
  updateVendor: (id, updatedFields) =>
    set({
      vendors: get().vendors.map((v) =>
        v.vendor_id === id ? { ...v, ...updatedFields } : v
      ),
    }),
  deleteVendor: (id) =>
    set({ vendors: get().vendors.filter((v) => v.vendor_id !== id) }),

  // Product Actions
  addProduct: (prod) => set({ products: [...get().products, prod] }),
  updateProduct: (code, updatedFields) =>
    set({
      products: get().products.map((p) =>
        p.kode_product === code ? { ...p, ...updatedFields } : p
      ),
    }),
  deleteProduct: (code) =>
    set({ products: get().products.filter((p) => p.kode_product !== code) }),

  // Sales Actions
  addSale: (sale) => set({ sales: [...get().sales, sale] }),
  updateSale: (code, updatedFields) =>
    set({
      sales: get().sales.map((s) =>
        s.kode_unik === code ? { ...s, ...updatedFields } : s
      ),
    }),
  deleteSale: (code) =>
    set({ sales: get().sales.filter((s) => s.kode_unik !== code) }),

  // Purchases actions
  addPurchasePT: (p) => set({ purchasesPT: [...get().purchasesPT, p] }),
  updatePurchasePT: (code, updatedFields) =>
    set({
      purchasesPT: get().purchasesPT.map((p) =>
        p.kode_unik === code ? { ...p, ...updatedFields } : p
      ),
    }),
  deletePurchasePT: (code) =>
    set({ purchasesPT: get().purchasesPT.filter((p) => p.kode_unik !== code) }),
  addPurchaseNonPT: (p) => set({ purchasesNonPT: [...get().purchasesNonPT, p] }),
  updatePurchaseNonPT: (code, updatedFields) =>
    set({
      purchasesNonPT: get().purchasesNonPT.map((p) =>
        p.kode_unik === code ? { ...p, ...updatedFields } : p
      ),
    }),
  deletePurchaseNonPT: (code) =>
    set({ purchasesNonPT: get().purchasesNonPT.filter((p) => p.kode_unik !== code) }),

  // Goods Receive Notes Actions
  addGoodsReceiveNote: (grn) => set({ goodsReceiveNotes: [...get().goodsReceiveNotes, grn] }),
  updateGoodsReceiveNote: (id, updatedFields) =>
    set({
      goodsReceiveNotes: get().goodsReceiveNotes.map((g) =>
        g.id === id ? { ...g, ...updatedFields } : g
      ),
    }),
  deleteGoodsReceiveNote: (id) =>
    set({ goodsReceiveNotes: get().goodsReceiveNotes.filter((g) => g.id !== id) }),

  // Synchronization Setters
  setCustomers: (customers) => set({ customers }),
  setProducts: (products) => set({ products }),
  setSales: (sales) => set({ sales }),
  setPurchasesPT: (purchasesPT) => set({ purchasesPT }),
  setPurchasesNonPT: (purchasesNonPT) => set({ purchasesNonPT }),
  setVendors: (vendors) => set({ vendors }),
  setGoodsReceiveNotes: (goodsReceiveNotes) => set({ goodsReceiveNotes }),
}));
