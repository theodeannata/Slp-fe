import { supabase } from "./supabaseClient";
import { Customer, Product, Sale, Purchase, Vendor } from "./store";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "")
).replace(/\/$/, "");

export const SERVICE_OFFLINE_MESSAGE = "Service is currently offline. Please try again later.";

export function isServiceOfflineError(err: unknown): boolean {
  if (!err) return false;
  const message = err instanceof Error ? err.message : String(err);
  return (
    message === SERVICE_OFFLINE_MESSAGE ||
    message.includes("Failed to fetch") ||
    message.includes("NetworkError") ||
    message.includes("ERR_CONNECTION_REFUSED") ||
    message.includes("Load failed")
  );
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

async function performFetch(url: string, options: RequestInit): Promise<Response> {
  if (!API_BASE_URL) {
    throw new Error(SERVICE_OFFLINE_MESSAGE);
  }
  let response: Response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error(SERVICE_OFFLINE_MESSAGE);
  }
  if (response.status === 502 || response.status === 503 || response.status === 504) {
    throw new Error(SERVICE_OFFLINE_MESSAGE);
  }
  return response;
}

// Standard client wrapper
async function fetchFromBackend(endpoint: string, options: RequestInit = {}) {
  const token = await getAccessToken();

  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  const response = await performFetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorDetail = "API Request failed";
    try {
      const err = await response.json();
      if (err.detail) {
        if (typeof err.detail === "string") {
          errorDetail = err.detail;
        } else if (Array.isArray(err.detail)) {
          // Standard FastAPI Validation error
          errorDetail = err.detail
            .map((d: any) => `${d.loc?.join(".") || "field"}: ${d.msg}`)
            .join(", ");
        }
      }
    } catch {
      errorDetail = `HTTP Error ${response.status}: ${response.statusText}`;
    }
    throw new Error(errorDetail);
  }

  const text = await response.text();
  return text ? JSON.parse(text) : {};
}

// Client API object export
export const api = {
  customers: {
    list: () => fetchFromBackend("/api/v1/customers?limit=10000"),
    get: (id: string) => fetchFromBackend(`/api/v1/customers/${id}`),
    create: (data: Customer) =>
      fetchFromBackend("/api/v1/customers", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<Customer>) =>
      fetchFromBackend(`/api/v1/customers/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchFromBackend(`/api/v1/customers/${id}`, {
        method: "DELETE",
      }),
  },
  vendors: {
    list: () => fetchFromBackend("/api/v1/vendors?limit=10000"),
    get: (id: string) => fetchFromBackend(`/api/v1/vendors/${id}`),
    create: (data: Vendor) =>
      fetchFromBackend("/api/v1/vendors", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<Vendor>) =>
      fetchFromBackend(`/api/v1/vendors/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchFromBackend(`/api/v1/vendors/${id}`, {
        method: "DELETE",
      }),
  },
  products: {
    list: () => fetchFromBackend("/api/v1/products?limit=10000"),
    get: (code: string) => fetchFromBackend(`/api/v1/products/${code}`),
    create: (data: Product) =>
      fetchFromBackend("/api/v1/products", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (code: string, data: Partial<Product>) =>
      fetchFromBackend(`/api/v1/products/${code}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (code: string) =>
      fetchFromBackend(`/api/v1/products/${code}`, {
        method: "DELETE",
      }),
  },
  sales: {
    list: (source?: string, tab?: string, year?: string) => {
      let query = "?limit=10000";
      if (source) query += `&source=${encodeURIComponent(source)}`;
      if (tab) query += `&tab=${encodeURIComponent(tab)}`;
      if (year) query += `&year=${encodeURIComponent(year)}`;
      return fetchFromBackend(`/api/v1/sales${query}`);
    },
    get: (code: string) => fetchFromBackend(`/api/v1/sales/${encodeURIComponent(code)}`),
    create: (data: Sale) =>
      fetchFromBackend("/api/v1/sales", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (code: string, data: Partial<Sale>) =>
      fetchFromBackend(`/api/v1/sales/${encodeURIComponent(code)}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (code: string) =>
      fetchFromBackend(`/api/v1/sales/${encodeURIComponent(code)}`, {
        method: "DELETE",
      }),
  },
  purchases: {
    listPT: (year?: string) => {
      const query = year ? `?limit=10000&year=${encodeURIComponent(year)}` : "?limit=10000";
      return fetchFromBackend(`/api/v1/purchases/pt${query}`);
    },
    createPT: (data: Purchase) =>
      fetchFromBackend("/api/v1/purchases/pt", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    updatePT: (code: string, data: Partial<Purchase>) =>
      fetchFromBackend(`/api/v1/purchases/pt/${encodeURIComponent(code)}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    deletePT: (code: string) =>
      fetchFromBackend(`/api/v1/purchases/pt/${encodeURIComponent(code)}`, {
        method: "DELETE",
      }),
    listNonPT: (year?: string) => {
      const query = year ? `?limit=10000&year=${encodeURIComponent(year)}` : "?limit=10000";
      return fetchFromBackend(`/api/v1/purchases/non-pt${query}`);
    },
    createNonPT: (data: Purchase) =>
      fetchFromBackend("/api/v1/purchases/non-pt", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    updateNonPT: (code: string, data: Partial<Purchase>) =>
      fetchFromBackend(`/api/v1/purchases/non-pt/${encodeURIComponent(code)}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    deleteNonPT: (code: string) =>
      fetchFromBackend(`/api/v1/purchases/non-pt/${encodeURIComponent(code)}`, {
        method: "DELETE",
      }),
  },
  goodsReceiveNotes: {
    list: (pembelianId?: string, beliNonPtId?: string) => {
      let query = "?limit=10000";
      if (pembelianId) query += `&pembelian_id=${encodeURIComponent(pembelianId)}`;
      if (beliNonPtId) query += `&beli_non_pt_id=${encodeURIComponent(beliNonPtId)}`;
      return fetchFromBackend(`/api/v1/goods-receive-notes${query}`);
    },
    get: (id: string) => fetchFromBackend(`/api/v1/goods-receive-notes/${id}`),
    create: (data: any) =>
      fetchFromBackend("/api/v1/goods-receive-notes", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: any) =>
      fetchFromBackend(`/api/v1/goods-receive-notes/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchFromBackend(`/api/v1/goods-receive-notes/${id}`, {
        method: "DELETE",
      }),
  },
  bankStatements: {
    getPeriods: (): Promise<Array<{ period_month: string; count: number }>> =>
      fetchFromBackend("/api/v1/bank-statements/periods"),
    list: (periodMonth?: string, account?: string) => {
      let endpoint = `/api/v1/bank-statements?limit=10000`;
      if (periodMonth && periodMonth !== "ALL") endpoint += `&period_month=${encodeURIComponent(periodMonth)}`;
      if (account && account !== "ALL") endpoint += `&account=${encodeURIComponent(account)}`;
      return fetchFromBackend(endpoint);
    },
    create: (data: any) =>
      fetchFromBackend("/api/v1/bank-statements", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: any) =>
      fetchFromBackend(`/api/v1/bank-statements/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchFromBackend(`/api/v1/bank-statements/${id}`, {
        method: "DELETE",
      }),
    match: (bankPtId: string, penjualanKodeUnik: string, allocatedAmount: number, rememberPayer: boolean = false) =>
      fetchFromBackend("/api/v1/bank-statements/match", {
        method: "POST",
        body: JSON.stringify({
          bank_pt_id: bankPtId,
          penjualan_kode_unik: penjualanKodeUnik,
          allocated_amount: allocatedAmount,
          remember_payer: rememberPayer,
        }),
      }),
    batchMatch: (
      allocations: Array<{ bank_pt_id: string; penjualan_kode_unik: string; allocated_amount: number }>,
      rememberPayer: boolean = false
    ) =>
      fetchFromBackend("/api/v1/bank-statements/batch-match", {
        method: "POST",
        body: JSON.stringify({ allocations, remember_payer: rememberPayer }),
      }),
    unmatch: (bankPtId: string) =>
      fetchFromBackend(`/api/v1/bank-statements/unmatch/${bankPtId}`, {
        method: "POST",
      }),
    confirmSuggestion: (recordId: string, rememberPayer: boolean = false) =>
      fetchFromBackend(`/api/v1/bank-statements/confirm-suggestion/${recordId}?remember_payer=${rememberPayer}`, {
        method: "POST",
      }),
    rememberPayer: (payerName: string, customerName: string) =>
      fetchFromBackend("/api/v1/bank-statements/remember-payer", {
        method: "POST",
        body: JSON.stringify({ payer_name: payerName, customer_name: customerName }),
      }),
    autoReconcile: (periodMonth?: string) => {
      let query = "";
      if (periodMonth && periodMonth !== "ALL") query = `?period_month=${encodeURIComponent(periodMonth)}`;
      return fetchFromBackend(`/api/v1/bank-statements/auto-reconcile${query}`, {
        method: "POST",
      });
    },
    upload: async (file: File, periodMonth: string = "2026-07", autoMatch: boolean = false) => {
      const formData = new FormData();
      formData.append("file", file);
      const token = await getAccessToken();
      const response = await performFetch(
        `${API_BASE_URL}/api/v1/bank-statements/upload?period_month=${encodeURIComponent(periodMonth)}&auto_match=${autoMatch}`,
        {
          method: "POST",
          headers: {
            ...(token && { Authorization: `Bearer ${token}` }),
          },
          body: formData,
        }
      );
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(errText || "Failed to upload statement file.");
      }
      return response.json();
    },
  },
  users: {
    list: () => fetchFromBackend("/api/v1/users"),
    create: (data: { email: string; password?: string; role: string }) =>
      fetchFromBackend("/api/v1/users", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    updateRole: (id: string, role: "admin" | "master" | "db_admin") =>
      fetchFromBackend(`/api/v1/users/${id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      }),
    delete: (id: string) =>
      fetchFromBackend(`/api/v1/users/${id}`, {
        method: "DELETE",
      }),
    changePassword: (id: string, password: string) =>
      fetchFromBackend(`/api/v1/users/${id}/password`, {
        method: "PUT",
        body: JSON.stringify({ password }),
      }),
  },
  taxInvoices: {
    pendingSales: (params?: { year?: string; month?: number; npwp_only?: boolean }) => {
      const qs = new URLSearchParams();
      if (params?.year) qs.set("year", params.year);
      if (params?.month) qs.set("month", String(params.month));
      if (params?.npwp_only !== undefined) qs.set("npwp_only", String(params.npwp_only));
      const query = qs.toString() ? `?${qs.toString()}` : "";
      return fetchFromBackend(`/api/v1/tax-invoices/pending-sales${query}`);
    },
    tagCatatan: (no_sj_inv: string, catatan: string) =>
      fetchFromBackend("/api/v1/tax-invoices/tag-catatan", {
        method: "POST",
        body: JSON.stringify({ no_sj_inv, catatan }),
      }),
    exportXlsx: async (payload: { invoice_numbers: string[] }): Promise<Blob> => {
      const token = await getAccessToken();
      const res = await performFetch(`${API_BASE_URL}/api/v1/tax-invoices/export-xlsx`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await res.text() || "Failed to export Coretax XLSX.");
      return res.blob();
    },
    exportXml: async (payload: { invoice_numbers: string[] }): Promise<Blob> => {
      const token = await getAccessToken();
      const res = await performFetch(`${API_BASE_URL}/api/v1/tax-invoices/export-xml`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await res.text() || "Failed to export Coretax XML.");
      return res.blob();
    },
  },
};
export default api;
