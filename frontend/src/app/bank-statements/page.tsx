"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAppStore, BankStatement, Sale } from "@/lib/store";
import { api } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { useTranslation } from "@/lib/i18n";
import { useForm } from "react-hook-form";
import {
  CreditCard,
  Lock,
  Plus,
  Upload,
  Save,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  Filter,
  ArrowUpRight,
  ArrowDownLeft,
  DollarSign,
  Zap,
  Link as LinkIcon,
  Unlink,
  FileText,
  FileSpreadsheet,
  UploadCloud,
  Check,
  Download,
  RotateCcw,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import {
  FeedbackAlerts,
  FormFooter,
  SimpleSelect,
} from "@/components/shared";

export default function BankStatementsPage() {
  const router = useRouter();
  const { t, formatCurrency } = useTranslation();
  const { isMockMode, sales, role } = useAppStore();

  useEffect(() => {
    if (role === "admin") {
      router.push("/");
    }
  }, [role, router]);

  const [data, setData] = useState<BankStatement[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Filter States
  const [periodMonth, setPeriodMonth] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "INFLOW" | "OUTFLOW">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "MATCHED" | "SUGGESTED" | "UNMATCHED">("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Period & Export States
  const [availablePeriods, setAvailablePeriods] = useState<Array<{ period_month: string; count: number }>>([]);
  const [isExporting, setIsExporting] = useState(false);

  // Modal States
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [manualMatchModalOpen, setManualMatchModalOpen] = useState(false);
  const [rememberPayer, setRememberPayer] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Manual & Batch Assigning State
  const [selectedBankRowIds, setSelectedBankRowIds] = useState<string[]>([]);
  const [selectedBankRows, setSelectedBankRows] = useState<BankStatement[]>([]);
  const [salesSearch, setSalesSearch] = useState<string>("");
  const [salesList, setSalesList] = useState<Sale[]>(sales);
  const [selectedSales, setSelectedSales] = useState<Sale[]>([]);
  const [allocationsMap, setAllocationsMap] = useState<Record<string, number>>({});

  const { register, handleSubmit, reset, watch, setValue } = useForm<Partial<BankStatement>>();

  const loadPeriods = async () => {
    if (role === "admin") return;
    try {
      const periods = await api.bankStatements.getPeriods();
      if (periods && Array.isArray(periods)) {
        setAvailablePeriods(periods);
      }
    } catch (err) {
      console.warn("Could not load statement periods:", err);
    }
  };

  const loadData = async () => {
    if (role === "admin") return;
    setIsLoading(true);
    setError(null);
    try {
      const records: BankStatement[] = await api.bankStatements.list(periodMonth);
      setData(records);
    } catch (err: any) {
      setError(err.message || "Failed to load bank statement records.");
    } finally {
      setIsLoading(false);
    }
  };

  const loadSales = async () => {
    if (role === "admin") return;
    try {
      if (api.sales && api.sales.list) {
        const fetchedSales = await api.sales.list();
        setSalesList(fetchedSales);
      }
    } catch (err) {
      console.warn("Could not load sales for assignment modal:", err);
    }
  };

  useEffect(() => {
    if (role === "admin") return;
    loadPeriods();
  }, [role]);

  useEffect(() => {
    if (role === "admin") return;
    loadData();
    loadSales();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodMonth, isMockMode, role]);

  const formatPeriodLabel = (p: string) => {
    if (p.includes("-")) {
      const [year, month] = p.split("-");
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const mIdx = parseInt(month, 10) - 1;
      const mName = monthNames[mIdx] || month;
      return `BCAPT${month}${year.slice(2)} (${mName} ${year})`;
    }
    return p;
  };

  const getSheetName = (p: string) => {
    if (p.includes("-")) {
      const [year, month] = p.split("-");
      return `BCAPT${month}${year.slice(2)}`;
    }
    return p.slice(0, 31).replace(/[:\\/?*\[\]]/g, "_");
  };

  const exportToExcel = async (exportAllMonths: boolean = false) => {
    setIsExporting(true);
    setError(null);
    try {
      let rowsToExport: BankStatement[] = [];
      if (exportAllMonths || periodMonth === "ALL") {
        if (periodMonth === "ALL" && data.length > 0) {
          rowsToExport = data;
        } else {
          rowsToExport = await api.bankStatements.list("ALL");
        }
      } else {
        rowsToExport = data;
      }

      if (!rowsToExport || rowsToExport.length === 0) {
        setError("No statement records to download.");
        return;
      }

      // Group rows by period_month
      const grouped: Record<string, BankStatement[]> = {};
      for (const r of rowsToExport) {
        const pm = r.period_month || "Unknown";
        if (!grouped[pm]) {
          grouped[pm] = [];
        }
        grouped[pm].push(r);
      }

      const workbook = XLSX.utils.book_new();
      const sortedPeriodKeys = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

      for (const pm of sortedPeriodKeys) {
        const list = grouped[pm];
        const sheetData = list.map((item) => ({
          "Tanggal Terima": item.tanggal_terima || "",
          "Tanggal": item.tanggal || "",
          "Keterangan": item.keterangan || "",
          "Masuk": item.masuk !== null && item.masuk !== undefined ? item.masuk : 0,
          "Keluar": item.keluar !== null && item.keluar !== undefined ? item.keluar : 0,
          "Account": item.account || "",
          "Saldo": item.saldo !== null && item.saldo !== undefined ? item.saldo : 0,
          "No. Invoice": item.no_invoice || "",
          "Status": item.no_invoice ? "Lunas" : "Unmatched",
        }));

        const worksheet = XLSX.utils.json_to_sheet(sheetData);
        worksheet["!cols"] = [
          { wch: 15 },
          { wch: 14 },
          { wch: 45 },
          { wch: 18 },
          { wch: 18 },
          { wch: 12 },
          { wch: 18 },
          { wch: 22 },
          { wch: 14 },
        ];

        const sheetName = getSheetName(pm);
        XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
      }

      const timestamp = new Date().toISOString().slice(0, 10);
      const fileName =
        exportAllMonths || periodMonth === "ALL"
          ? `Rekening_Koran_All_Months_${timestamp}.xlsx`
          : `Rekening_Koran_${periodMonth}_${timestamp}.xlsx`;

      XLSX.writeFile(workbook, fileName);
      setSuccess(`Downloaded ${rowsToExport.length} entries into Excel (${sortedPeriodKeys.length} sheet${sortedPeriodKeys.length > 1 ? 's' : ''})!`);
      setTimeout(() => setSuccess(null), 4000);
    } catch (err: any) {
      console.error("Export error:", err);
      setError(err.message || "Failed to download Excel file.");
    } finally {
      setIsExporting(false);
    }
  };

  const formatRupiah = (num: number | null | undefined) => {
    if (num === null || num === undefined || isNaN(num)) return "-";
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(num);
  };

  const handleCellChange = (id: string, field: keyof BankStatement, value: any) => {
    setData((prevData) =>
      prevData.map((row) => {
        if (row.id === id) {
          const updated = { ...row, [field]: value };
          if (field === "masuk" || field === "keluar") {
            updated[field] = value ? Number(value) : null;
          }
          return updated;
        }
        return row;
      })
    );
  };

  const handleSaveRow = async (row: BankStatement) => {
    try {
      await api.bankStatements.update(row.id, {
        tanggal: row.tanggal,
        keterangan: row.keterangan,
        masuk: row.masuk,
        keluar: row.keluar,
        account: row.account,
        no_invoice: row.no_invoice,
      });
      setSuccess(`Updated bank transaction for ${row.tanggal}`);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || "Failed to update record.");
    }
  };

  const handleDeleteRow = async (id: string) => {
    if (!confirm("Are you sure you want to delete this statement entry?")) return;
    try {
      await api.bankStatements.delete(id);
      setData((prev) => prev.filter((r) => r.id !== id));
      setSuccess("Record deleted successfully.");
      setTimeout(() => setSuccess(null), 3000);
      loadPeriods();
    } catch (err: any) {
      setError(err.message || "Failed to delete record.");
    }
  };

  // Auto-Match Action
  const handleAutoReconcile = async () => {
    setActionLoading(true);
    setError(null);
    try {
      const res = await api.bankStatements.autoReconcile(periodMonth);
      const matched = res.matched_count || 0;
      const recognized = res.recognized_count || res.suggested_count || 0;
      setSuccess(
        `Auto-matching finished: ${matched} invoice(s) auto-matched & marked Lunas. ${
          recognized > 0 ? `${recognized} payment(s) from known customers recognized for assignment.` : "All eligible matched!"
        }`
      );
      if (recognized > 0) {
        setStatusFilter("SUGGESTED");
      }
      loadData();
      loadSales();
    } catch (err: any) {
      setError(err.message || "Failed automated matching.");
    } finally {
      setActionLoading(false);
    }
  };

  // 1-Click Confirm Suggestion for Reviewer (fallback if single invoice suggestion is present)
  const handleConfirmSuggestion = async (id: string, remember: boolean = false) => {
    setActionLoading(true);
    setError(null);
    try {
      const updated = await api.bankStatements.confirmSuggestion(id, remember);
      setData((prev) =>
        prev.map((r) =>
          r.id === id
            ? { ...r, ...updated, no_invoice: updated.no_invoice, suggested_invoice: null }
            : r
        )
      );
      setSuccess(
        `Confirmed match for invoice ${updated.no_invoice}! Both sheets synchronized.${
          remember ? " (Payer mapping registered for future statements)" : ""
        }`
      );
      setTimeout(() => setSuccess(null), 3000);
      loadSales();
    } catch (err: any) {
      setError(err.message || "Failed to confirm suggestion.");
    } finally {
      setActionLoading(false);
    }
  };

  // Open Multi-Payment / Multi-Invoice Assignment Modal
  const openMatchModal = (bankRowsToMatch: BankStatement[], prefillCustomer?: string) => {
    setSelectedBankRows(bankRowsToMatch);
    setSelectedSales([]);
    setAllocationsMap({});
    setRememberPayer(false);

    // If customer is known/passed, prefill customer query so open invoices show up immediately
    if (prefillCustomer) {
      setSalesSearch(prefillCustomer);
    } else if (bankRowsToMatch.length > 0 && bankRowsToMatch[0].suggested_customer) {
      setSalesSearch(bankRowsToMatch[0].suggested_customer);
    } else if (bankRowsToMatch.length > 0 && bankRowsToMatch[0].keterangan) {
      const match = bankRowsToMatch[0].keterangan.match(/\b0?\d{3,4}\b/);
      if (match) {
        setSalesSearch(match[0]);
      } else {
        setSalesSearch("");
      }
    } else {
      setSalesSearch("");
    }
    setManualMatchModalOpen(true);
  };

  // Toggle invoice selection in modal
  const toggleSaleSelection = (sale: Sale) => {
    setSelectedSales((prev) => {
      const exists = prev.some((s) => s.kode_unik === sale.kode_unik);
      if (exists) {
        const next = prev.filter((s) => s.kode_unik !== sale.kode_unik);
        setAllocationsMap((alloc) => {
          const updated = { ...alloc };
          delete updated[sale.kode_unik];
          return updated;
        });
        return next;
      } else {
        const next = [...prev, sale];
        // Calculate remaining funds for default allocation
        const totalFunds = selectedBankRows.reduce((sum, b) => sum + (b.masuk || 0), 0);
        const currentAllocated = Object.values(allocationsMap).reduce((a, b) => a + b, 0);
        const defaultAmt = Math.max(0, Math.min(totalFunds - currentAllocated, sale.sisa || 0));

        setAllocationsMap((alloc) => ({
          ...alloc,
          [sale.kode_unik]: defaultAmt,
        }));
        return next;
      }
    });
  };

  // Auto-distribute payment funds sequentially across selected invoices
  const handleAutoDistributeFunds = () => {
    const totalFunds = selectedBankRows.reduce((sum, b) => sum + (b.masuk || 0), 0);
    let remaining = totalFunds;
    const newAlloc: Record<string, number> = {};

    for (const sale of selectedSales) {
      const needed = sale.sisa || 0;
      const give = Math.min(remaining, needed);
      newAlloc[sale.kode_unik] = give;
      remaining = Math.max(0, remaining - give);
    }
    setAllocationsMap(newAlloc);
  };

  // Submit N:M Batch Assignment
  const handleConfirmBatchMatch = async () => {
    if (selectedBankRows.length === 0 || selectedSales.length === 0) return;
    setActionLoading(true);
    setError(null);

    try {
      const payloadAllocations: Array<{ bank_pt_id: string; penjualan_kode_unik: string; allocated_amount: number }> = [];

      for (const bankRow of selectedBankRows) {
        for (const sale of selectedSales) {
          const allocAmt = allocationsMap[sale.kode_unik] || 0;
          if (allocAmt > 0) {
            // Split payment proportionally if multiple bank payments are selected
            const bankPortion = allocAmt / selectedBankRows.length;
            payloadAllocations.push({
              bank_pt_id: bankRow.id,
              penjualan_kode_unik: sale.kode_unik,
              allocated_amount: bankPortion,
            });
          }
        }
      }

      if (payloadAllocations.length === 0) {
        setError("Please allocate at least some funds (> IDR 0) to selected invoices.");
        setActionLoading(false);
        return;
      }

      await api.bankStatements.batchMatch(payloadAllocations, rememberPayer);
      setSuccess(
        `Matched ${selectedBankRows.length} payment entry(ies) across ${selectedSales.length} sales invoice(s)!${
          rememberPayer ? " (Remembered payer mapping for future bank statements)" : ""
        }`
      );
      setManualMatchModalOpen(false);
      setSelectedBankRowIds([]);
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to assign payment.");
    } finally {
      setActionLoading(false);
    }
  };

  // Unlink Payment
  const handleUnmatch = async (row: BankStatement) => {
    if (!confirm(`Unlink invoice ${row.no_invoice} from this bank payment?`)) return;
    try {
      await api.bankStatements.unmatch(row.id);
      setSuccess("Unlinked invoice assignment successfully.");
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to unlink payment.");
    }
  };

  const handleAddSubmit = async (formData: Partial<BankStatement>) => {
    setActionLoading(true);
    setError(null);
    try {
      if (formData.tanggal && (!formData.period_month || formData.period_month === "ALL")) {
        formData.period_month = formData.tanggal.slice(0, 7);
      } else if (periodMonth !== "ALL") {
        formData.period_month = periodMonth;
      } else if (!formData.period_month) {
        formData.period_month = availablePeriods[0]?.period_month || "2026-09";
      }
      formData.masuk = formData.masuk ? Number(formData.masuk) : null;
      formData.keluar = formData.keluar ? Number(formData.keluar) : null;

      await api.bankStatements.create(formData);
      setSuccess("New bank entry created.");
      setAddModalOpen(false);
      reset();
      loadData();
      loadPeriods();
    } catch (err: any) {
      setError(err.message || "Failed to create entry.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpload = async (autoMatch: boolean) => {
    if (!uploadFile) return;
    setActionLoading(true);
    setError(null);
    try {
      const pMonth = periodMonth === "ALL" ? (availablePeriods[0]?.period_month || "2026-09") : periodMonth;
      const res = await api.bankStatements.upload(uploadFile, pMonth, false);
      const insertedCount = res?.length || 0;

      if (autoMatch) {
        const recRes = await api.bankStatements.autoReconcile(pMonth);
        const matched = recRes.matched_count || 0;
        const suggested = recRes.suggested_count || 0;
        setSuccess(
          `Uploaded ${uploadFile.name} (${insertedCount} rows). Reconciled: ${matched} auto-matched, ${suggested} flagged for review.`
        );
        if (suggested > 0) {
          setStatusFilter("SUGGESTED");
        }
      } else {
        setSuccess(`Uploaded ${insertedCount} entries from ${uploadFile.name} into Bank PT ledger.`);
      }

      setUploadModalOpen(false);
      setUploadFile(null);
      loadData();
      loadPeriods();
      loadSales();
    } catch (err: any) {
      setError(err.message || "Failed to upload bank statement file.");
    } finally {
      setActionLoading(false);
    }
  };

  // Account Category options with badges & clean keys
  const ACCOUNT_CATEGORIES = [
    { key: "ALL", label: "All Accounts" },
    { key: "AR", label: "AR" },
    { key: "AP", label: "AP" },
    { key: "Biaya", label: "Biaya" },
    { key: "Biaya PS", label: "Biaya PS" },
    { key: "CB", label: "CB" },
    { key: "Komisi", label: "Komisi" },
  ];

  // Dynamic category counts calculated across active data
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: data.length,
      AR: 0,
      AP: 0,
      Biaya: 0,
      "Biaya PS": 0,
      CB: 0,
      Komisi: 0,
    };
    for (const row of data) {
      const acc = (row.account || "").trim().toUpperCase();
      if (acc === "AR") counts.AR++;
      else if (acc === "AP") counts.AP++;
      else if (acc === "BIAYA") counts.Biaya++;
      else if (acc === "BIAYA PS") counts["Biaya PS"]++;
      else if (acc === "CB") counts.CB++;
      else if (acc === "KOMISI") counts.Komisi++;
      else if (acc) {
        counts[row.account!] = (counts[row.account!] || 0) + 1;
      }
    }
    return counts;
  }, [data]);

  const suggestedCount = useMemo(() => {
    return data.filter(
      (r) => (!r.no_invoice || r.no_invoice.trim() === "") && !!(r.suggested_customer || r.suggested_invoice)
    ).length;
  }, [data]);

  const matchedCount = useMemo(() => {
    return data.filter((r) => r.no_invoice && r.no_invoice.trim() !== "").length;
  }, [data]);

  const unmatchedCount = useMemo(() => {
    return data.filter(
      (r) => (!r.no_invoice || r.no_invoice.trim() === "") && !r.suggested_customer && !r.suggested_invoice
    ).length;
  }, [data]);

  // Multi-dimensional filtered data
  const filteredData = useMemo(() => {
    return data.filter((row) => {
      // 1. Account Category Match
      if (categoryFilter !== "ALL") {
        const rowAcc = (row.account || "").trim().toUpperCase();
        if (rowAcc !== categoryFilter.trim().toUpperCase()) {
          return false;
        }
      }

      // 2. Flow Filter (Masuk / Keluar)
      if (typeFilter === "INFLOW" && (row.masuk || 0) <= 0) {
        return false;
      }
      if (typeFilter === "OUTFLOW" && (row.keluar || 0) <= 0) {
        return false;
      }

      // 3. Status Filter (Matched with Invoice vs Known Customer vs Unmatched)
      if (statusFilter === "MATCHED" && (!row.no_invoice || row.no_invoice.trim() === "")) {
        return false;
      }
      if (statusFilter === "SUGGESTED" && (row.no_invoice || (!row.suggested_customer && !row.suggested_invoice))) {
        return false;
      }
      if (statusFilter === "UNMATCHED" && (row.no_invoice || row.suggested_customer || row.suggested_invoice)) {
        return false;
      }

      // 4. Search Filter (Description, Invoice, Account, Dates, Raw/Formatted Amounts)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const cleanDigits = q.replace(/[^0-9]/g, "");

        const desc = (row.keterangan || "").toLowerCase();
        const inv = (row.no_invoice || "").toLowerCase();
        const acc = (row.account || "").toLowerCase();
        const tgl = (row.tanggal || "").toLowerCase();
        const tglTerima = (row.tanggal_terima || "").toLowerCase();

        const matchText =
          desc.includes(q) ||
          inv.includes(q) ||
          acc.includes(q) ||
          tgl.includes(q) ||
          tglTerima.includes(q);

        if (matchText) return true;

        if (cleanDigits.length >= 3) {
          const mStr = String(row.masuk || 0);
          const kStr = String(row.keluar || 0);
          const sStr = String(row.saldo || 0);
          if (mStr.includes(cleanDigits) || kStr.includes(cleanDigits) || sStr.includes(cleanDigits)) {
            return true;
          }
        }

        return false;
      }

      return true;
    });
  }, [data, categoryFilter, typeFilter, statusFilter, searchQuery]);

  const filteredSales = useMemo(() => {
    let list = salesList;
    if (salesSearch.trim()) {
      const q = salesSearch.toLowerCase().trim();
      list = list.filter((s) =>
        (s.kode_unik && s.kode_unik.toLowerCase().includes(q)) ||
        (s.no_sj_inv && s.no_sj_inv.toLowerCase().includes(q)) ||
        (s.customer && s.customer.toLowerCase().includes(q))
      );
    }
    // Show open unpaid invoices (sisa > 0) first, sorted chronologically
    return [...list].sort((a, b) => {
      const aUnpaid = (a.sisa || 0) > 0 ? 1 : 0;
      const bUnpaid = (b.sisa || 0) > 0 ? 1 : 0;
      if (aUnpaid !== bUnpaid) return bUnpaid - aUnpaid;
      return (a.tgl || "").localeCompare(b.tgl || "");
    });
  }, [salesList, salesSearch]);

  // Overall and Filtered Totals for reactive KPI display
  const totalInflow = useMemo(() => data.reduce((acc, r) => acc + (r.masuk || 0), 0), [data]);
  const totalOutflow = useMemo(() => data.reduce((acc, r) => acc + (r.keluar || 0), 0), [data]);
  const filteredInflow = useMemo(() => filteredData.reduce((acc, r) => acc + (r.masuk || 0), 0), [filteredData]);
  const filteredOutflow = useMemo(() => filteredData.reduce((acc, r) => acc + (r.keluar || 0), 0), [filteredData]);
  const filteredNet = filteredInflow - filteredOutflow;
  const latestSaldo = data.length > 0 ? data[data.length - 1].saldo || 0 : 0;

  const isAnyFilterActive =
    categoryFilter !== "ALL" ||
    typeFilter !== "ALL" ||
    statusFilter !== "ALL" ||
    searchQuery.trim() !== "";

  const handleResetFilters = () => {
    setCategoryFilter("ALL");
    setTypeFilter("ALL");
    setStatusFilter("ALL");
    setSearchQuery("");
  };

  // Restricted view for Admin role
  if (role === "admin") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] max-w-xl mx-auto text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-slate-50 dark:bg-zinc-900 border border-border-custom flex items-center justify-center text-foreground shadow-sm">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-foreground">
            Bank Statements Module Restricted
          </h2>
          <p className="text-slate-500 dark:text-slate-450 text-sm leading-relaxed">
            Access to bank statements is protected under system security policies. Accounts with the <strong className="font-bold text-foreground">Admin</strong> role do not have permission to access Bank Statements.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-card p-6 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-primary/10 rounded-xl text-primary">
              <CreditCard className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {t.bankStatements.title}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t.bankStatements.subtitle}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <SimpleSelect
            value={periodMonth}
            onValueChange={setPeriodMonth}
            className="w-auto min-w-[220px] h-9 text-sm font-semibold shadow-sm"
            options={[
              {
                value: "ALL",
                label: `All Statement Periods (${
                  availablePeriods.length > 0
                    ? `${availablePeriods.reduce((acc, p) => acc + p.count, 0).toLocaleString()} Rows`
                    : `${data.length} Rows`
                })`,
              },
              ...availablePeriods.map((p) => ({
                value: p.period_month,
                label: `Period: ${p.period_month} (${formatPeriodLabel(p.period_month)}) (${p.count} rows)`,
              })),
            ]}
          />

          <Button
            variant="outline"
            onClick={() => exportToExcel(periodMonth === "ALL")}
            disabled={isExporting || isLoading}
            className="flex items-center gap-2 border-emerald-600/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 font-medium"
            title={
              periodMonth === "ALL"
                ? "Download all monthly statements into Excel (one sheet per month)"
                : `Download ${periodMonth} statement into Excel`
            }
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>
              {periodMonth === "ALL" ? "Export Excel (1 Sheet/Month)" : `Export Excel (${periodMonth})`}
            </span>
          </Button>

          {periodMonth !== "ALL" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => exportToExcel(true)}
              disabled={isExporting || isLoading}
              className="text-xs text-muted-foreground hover:text-foreground h-9 px-2"
              title="Download all monthly statements (1 sheet per month)"
            >
              Export All (1 Sheet/Mo)
            </Button>
          )}

          <Button
            onClick={handleAutoReconcile}
            disabled={actionLoading}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-sm transition-all"
            title="Automate matching for all unmatched entries against open sales invoices"
          >
            {actionLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
            )}
            <span>Auto Match</span>
            {suggestedCount > 0 && (
              <span className="px-1.5 py-0.2 text-[10px] bg-amber-400 text-amber-950 font-black rounded-full shadow-sm">
                {suggestedCount} review
              </span>
            )}
          </Button>

          <Button
            onClick={() => setUploadModalOpen(true)}
            className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-sm"
          >
            <Upload className="w-4 h-4" /> {t.bankStatements.uploadStatement}
          </Button>

          {selectedBankRowIds.length > 0 && (
            <Button
              onClick={() => {
                const rows = data.filter((r) => selectedBankRowIds.includes(r.id));
                openMatchModal(rows);
              }}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white animate-pulse"
            >
              <LinkIcon className="w-4 h-4" />
              Batch Match ({selectedBankRowIds.length})
            </Button>
          )}

          <Button
            onClick={() => setAddModalOpen(true)}
            className="flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> {t.common.add}
          </Button>
        </div>
      </div>

      <FeedbackAlerts error={error} success={success} />

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-card p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Inflow (MASUK)</p>
              {isAnyFilterActive && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">Filtered</span>
              )}
            </div>
            <p className="text-xl font-bold text-emerald-500 mt-1">{formatRupiah(filteredInflow)}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {isAnyFilterActive ? `Overall: ${formatRupiah(totalInflow)}` : "Total incoming credit"}
            </p>
          </div>
          <div className="p-3 bg-emerald-500/10 rounded-xl text-emerald-500">
            <ArrowDownLeft className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-card p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Outflow (KELUAR)</p>
              {isAnyFilterActive && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold">Filtered</span>
              )}
            </div>
            <p className="text-xl font-bold text-rose-500 mt-1">{formatRupiah(filteredOutflow)}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {isAnyFilterActive ? `Overall: ${formatRupiah(totalOutflow)}` : "Total outgoing debit"}
            </p>
          </div>
          <div className="p-3 bg-rose-500/10 rounded-xl text-rose-500">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-card p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              {isAnyFilterActive ? "Filtered Net Movement" : "Ending Balance (SALDO)"}
            </p>
            <p className={`text-xl font-bold mt-1 ${isAnyFilterActive ? (filteredNet >= 0 ? "text-emerald-500" : "text-rose-500") : "text-blue-500"}`}>
              {formatRupiah(isAnyFilterActive ? filteredNet : latestSaldo)}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {isAnyFilterActive ? "Inflow minus Outflow" : "Latest statement balance"}
            </p>
          </div>
          <div className="p-3 bg-blue-500/10 rounded-xl text-blue-500">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-card p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Filtered Entries</p>
            <p className="text-xl font-bold text-foreground mt-1">
              {filteredData.length.toLocaleString()} <span className="text-xs font-normal text-muted-foreground">/ {data.length.toLocaleString()}</span>
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {data.length > 0 ? `${((filteredData.length / data.length) * 100).toFixed(0)}% visible` : "0%"}
            </p>
          </div>
          <div className="p-3 bg-purple-500/10 rounded-xl text-purple-500">
            <CreditCard className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-card p-4 rounded-2xl border border-border shadow-sm space-y-3">
        {/* Account Category Filter Segmented Group */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5 mr-0.5">
              <Filter className="w-3.5 h-3.5 text-muted-foreground" />
              Account:
            </span>
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-muted/40 rounded-xl border border-border">
              {ACCOUNT_CATEGORIES.map(({ key, label }) => {
                const isActive = categoryFilter === key;
                const count = categoryCounts[key] ?? 0;
                return (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant={isActive ? "secondary" : "ghost"}
                    onClick={() => setCategoryFilter(key)}
                    className={`h-7 px-2.5 rounded-lg text-xs gap-1.5 ${
                      isActive ? "bg-background text-foreground shadow-sm font-semibold ring-1 ring-border/60" : "text-muted-foreground font-medium"
                    }`}
                  >
                    <span>{label}</span>
                    <Badge
                      variant={isActive ? "default" : "outline"}
                      className={`px-1.5 py-0 h-4 text-[10px] font-mono ${count === 0 && !isActive ? "opacity-40" : ""}`}
                    >
                      {count.toLocaleString()}
                    </Badge>
                  </Button>
                );
              })}
            </div>
          </div>

          {isAnyFilterActive && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
              className="text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1.5 h-8 px-2.5 self-start lg:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Filters</span>
            </Button>
          )}
        </div>

        {/* Secondary Dimension Filters & Universal Search */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between pt-2.5 border-t border-border/50">
          <div className="flex flex-wrap items-center gap-2">
            {/* Flow Type Toggle */}
            <div className="inline-flex rounded-xl border border-border p-1 bg-muted/40 text-xs gap-0.5">
              {([
                { key: "ALL", label: "All Flows" },
                { key: "INFLOW", label: "Masuk", icon: ArrowDownLeft },
                { key: "OUTFLOW", label: "Keluar", icon: ArrowUpRight },
              ] as const).map((f) => {
                const Icon = "icon" in f ? f.icon : null;
                return (
                  <Button
                    key={f.key}
                    type="button"
                    size="sm"
                    variant={typeFilter === f.key ? "default" : "ghost"}
                    onClick={() => setTypeFilter(f.key)}
                    className="h-7 px-2.5 rounded-lg text-xs font-medium gap-1"
                  >
                    {Icon && <Icon className="w-3 h-3" />}
                    {f.label}
                  </Button>
                );
              })}
            </div>

            {/* Reconciliation Match Status Toggle */}
            <div className="inline-flex rounded-xl border border-border p-1 bg-muted/40 text-xs gap-0.5">
              {([
                { key: "ALL", label: "All Status" },
                { key: "MATCHED", label: `Matched (${matchedCount})`, icon: Check },
                { key: "SUGGESTED", label: `Known Customer (${suggestedCount})`, icon: AlertCircle },
                { key: "UNMATCHED", label: `Unmatched (${unmatchedCount})` },
              ] as const).map((s) => {
                const Icon = "icon" in s ? s.icon : null;
                return (
                  <Button
                    key={s.key}
                    type="button"
                    size="sm"
                    variant={statusFilter === s.key ? "default" : "ghost"}
                    onClick={() => setStatusFilter(s.key)}
                    className="h-7 px-2.5 rounded-lg text-xs font-medium gap-1"
                  >
                    {Icon && <Icon className="w-3 h-3" />}
                    {s.label}
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Universal Search Input */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search description, invoice, amount..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-8 h-9 text-sm font-medium shadow-sm"
            />
            {searchQuery && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Editable Table Container */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-12 text-center text-muted-foreground flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <span>{t.common.loading}</span>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            {t.common.noMatchingRecords}
          </div>
        ) : (
          <Table>
            <TableHeader className="bg-muted/40 text-xs uppercase font-semibold text-muted-foreground">
              <TableRow className="hover:bg-muted/40">
                <TableHead className="p-3.5 w-10 text-center">
                  <Checkbox
                    checked={
                      filteredData.filter((r) => r.masuk && r.masuk > 0).length > 0 &&
                      filteredData
                        .filter((r) => r.masuk && r.masuk > 0)
                        .every((r) => selectedBankRowIds.includes(r.id))
                    }
                    onCheckedChange={(checked) => {
                      if (checked) {
                        const creditIds = filteredData.filter((r) => r.masuk && r.masuk > 0).map((r) => r.id);
                        setSelectedBankRowIds(creditIds);
                      } else {
                        setSelectedBankRowIds([]);
                      }
                    }}
                  />
                </TableHead>
                <TableHead className="p-3.5 w-36">{t.bankStatements.transactionDate}</TableHead>
                <TableHead className="p-3.5">{t.bankStatements.description}</TableHead>
                <TableHead className="p-3.5 w-40 text-right">{t.bankStatements.credit}</TableHead>
                <TableHead className="p-3.5 w-40 text-right">{t.bankStatements.debit}</TableHead>
                <TableHead className="p-3.5 w-36">ACCOUNT</TableHead>
                <TableHead className="p-3.5 w-44 text-right">SALDO</TableHead>
                <TableHead className="p-3.5 w-44">{t.bankStatements.reconciliationStatus}</TableHead>
                <TableHead className="p-3.5 w-28 text-center">{t.common.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredData.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="p-2 text-center">
                    {row.masuk && row.masuk > 0 ? (
                      <Checkbox
                        checked={selectedBankRowIds.includes(row.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setSelectedBankRowIds((prev) => [...prev, row.id]);
                          } else {
                            setSelectedBankRowIds((prev) => prev.filter((id) => id !== row.id));
                          }
                        }}
                      />
                    ) : null}
                  </TableCell>
                  <TableCell className="p-2">
                    <Input
                      type="date"
                      value={row.tanggal || ""}
                      onChange={(e) => handleCellChange(row.id, "tanggal", e.target.value)}
                      className="h-8 px-2 text-xs font-semibold"
                    />
                  </TableCell>
                  <TableCell className="p-2">
                    <Input
                      type="text"
                      value={row.keterangan || ""}
                      onChange={(e) => handleCellChange(row.id, "keterangan", e.target.value)}
                      className="h-8 px-2 text-xs font-semibold"
                    />
                  </TableCell>
                  <TableCell className="p-2">
                    <Input
                      type="number"
                      value={row.masuk || ""}
                      placeholder="0"
                      onChange={(e) => handleCellChange(row.id, "masuk", e.target.value)}
                      className="h-8 px-2 text-xs font-bold text-right text-emerald-500 dark:text-emerald-400"
                    />
                  </TableCell>
                  <TableCell className="p-2">
                    <Input
                      type="number"
                      value={row.keluar || ""}
                      placeholder="0"
                      onChange={(e) => handleCellChange(row.id, "keluar", e.target.value)}
                      className="h-8 px-2 text-xs font-bold text-right text-rose-500 dark:text-rose-400"
                    />
                  </TableCell>
                  <TableCell className="p-2">
                    <SimpleSelect
                      value={row.account || "AR"}
                      onValueChange={(val) => handleCellChange(row.id, "account", val)}
                      size="sm"
                      className="h-8 text-xs font-bold"
                      options={[
                        { value: "AR", label: "AR (Sales)" },
                        { value: "AP", label: "AP (Purchases)" },
                        { value: "Biaya", label: "Biaya" },
                        { value: "Biaya PS", label: "Biaya PS" },
                        { value: "CB", label: "CB (Payroll)" },
                        { value: "Komisi", label: "Komisi" },
                      ]}
                    />
                  </TableCell>
                  <TableCell className="p-3 text-right font-bold text-blue-500 text-xs">
                    {formatRupiah(row.saldo)}
                  </TableCell>
                  <TableCell className="p-3">
                    {row.no_invoice ? (
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-purple-400 bg-purple-500/10 px-2 py-1 rounded-md border border-purple-500/20">
                          {row.no_invoice}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => handleUnmatch(row)}
                          className="text-muted-foreground hover:text-destructive"
                          title="Unlink Payment Assignment"
                        >
                          <Unlink className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    ) : (row.suggested_customer || row.suggested_invoice) ? (
                      <div className="flex flex-col gap-1.5 items-start">
                        <span
                          className="font-medium text-[11px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 max-w-[220px] truncate"
                          title={`Recognized Customer: ${row.suggested_customer || row.suggested_invoice}`}
                        >
                          Cust: {row.suggested_customer || row.suggested_invoice}
                        </span>
                        <Button
                          type="button"
                          size="xs"
                          onClick={() => openMatchModal([row], row.suggested_customer || undefined)}
                          className="text-xs font-bold gap-1.5 shadow-sm"
                          title="Filter open unpaid invoices for this recognized customer"
                        >
                          <LinkIcon className="w-3.5 h-3.5" /> Match Invoices
                        </Button>
                      </div>
                    ) : row.masuk && row.masuk > 0 ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => openMatchModal([row])}
                        className="text-xs font-semibold text-emerald-600 bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/20 gap-1.5"
                        title="Assign to Sales Invoice(s)"
                      >
                        <LinkIcon className="w-3.5 h-3.5" /> Assign
                      </Button>
                    ) : (
                      <span className="text-muted-foreground text-xs">-</span>
                    )}
                  </TableCell>
                  <TableCell className="p-2 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => handleSaveRow(row)}
                        className="text-muted-foreground hover:text-primary"
                        title="Save inline changes"
                      >
                        <Save className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => handleDeleteRow(row.id)}
                        className="text-muted-foreground hover:text-destructive"
                        title="Delete entry"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Multi-Payment & Multi-Invoice Manual Assignment Modal */}
      <Modal
        isOpen={manualMatchModalOpen}
        onClose={() => setManualMatchModalOpen(false)}
        title="Multi-Payment & Multi-Invoice Matching Matrix (N:M)"
      >
        <div className="space-y-4">
          {/* Selected Bank Payments Overview */}
          <div className="p-3 bg-muted/40 rounded-xl border border-border space-y-2">
            <div className="flex justify-between items-center text-xs font-bold text-foreground">
              <span>Selected Bank Payment Pool ({selectedBankRows.length} Entry/Entries)</span>
              <span className="text-emerald-500 text-sm font-extrabold">
                Total Funds: {formatRupiah(selectedBankRows.reduce((a, b) => a + (b.masuk || 0), 0))}
              </span>
            </div>

            <div className="max-h-28 overflow-y-auto space-y-1 divide-y divide-border/40">
              {selectedBankRows.map((b) => (
                <div key={b.id} className="pt-1 flex justify-between items-center text-[11px]">
                  <span className="font-mono text-muted-foreground truncate">{b.tanggal} — {b.keterangan}</span>
                  <span className="font-bold text-emerald-500 shrink-0 ml-2">+ {formatRupiah(b.masuk)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Search & Multi-Select Invoices */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <div className="flex items-center gap-2">
                <Label className="block text-xs font-bold text-foreground">
                  Select Target Invoices (`penjualan`)
                </Label>
                {salesSearch && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-semibold">
                    Filter: {salesSearch} ({filteredSales.length})
                  </span>
                )}
              </div>
              {selectedSales.length > 0 && (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={handleAutoDistributeFunds}
                  className="h-auto p-0 text-[11px] font-bold gap-1"
                >
                  <Zap className="w-3 h-3 text-amber-400" /> Auto-Distribute Funds
                </Button>
              )}
            </div>

            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Type customer name or invoice code (e.g. 0207)..."
                value={salesSearch}
                onChange={(e) => setSalesSearch(e.target.value)}
                className="pl-8 h-8 text-xs font-medium"
              />
            </div>

            <div className="max-h-44 overflow-y-auto border border-border rounded-xl divide-y divide-border">
              {filteredSales.map((s) => {
                const isSelected = selectedSales.some((sel) => sel.kode_unik === s.kode_unik);
                return (
                  <div
                    key={s.kode_unik}
                    onClick={() => toggleSaleSelection(s)}
                    className={`p-2.5 text-xs cursor-pointer hover:bg-muted/40 transition-colors flex justify-between items-center ${
                      isSelected ? "bg-primary/15 border-l-4 border-primary font-bold" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Checkbox checked={isSelected} className="pointer-events-none" />
                      <div>
                        <p className="font-mono text-primary font-bold">{s.kode_unik}</p>
                        <p className="text-muted-foreground text-[11px]">{s.customer}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-amber-500">{formatRupiah(s.sisa)} balance</p>
                      <p className="text-[10px] text-muted-foreground">Total: {formatRupiah(s.total_include)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Allocation Matrix Table */}
          {selectedSales.length > 0 && (
            <div className="p-3 bg-primary/5 border border-primary/20 rounded-xl space-y-3">
              <h4 className="text-xs font-bold text-primary flex items-center justify-between">
                <span>Allocation Matrix ({selectedSales.length} Selected Invoice/s)</span>
                <span className="text-[11px] text-muted-foreground">Adjust amounts per invoice</span>
              </h4>

              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {selectedSales.map((s) => (
                  <div key={s.kode_unik} className="flex justify-between items-center text-xs bg-background p-2 border border-border rounded-lg">
                    <div className="truncate pr-2">
                      <p className="font-bold font-mono text-foreground truncate">{s.kode_unik}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{s.customer}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] text-amber-500 font-semibold">Bal: {formatRupiah(s.sisa)}</span>
                      <Input
                        type="number"
                        value={allocationsMap[s.kode_unik] ?? 0}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setAllocationsMap((prev) => ({
                            ...prev,
                            [s.kode_unik]: val,
                          }));
                        }}
                        className="w-32 h-7 px-2 text-right font-bold text-emerald-500 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Fund Summary Bar */}
              {(() => {
                const totalFunds = selectedBankRows.reduce((sum, b) => sum + (b.masuk || 0), 0);
                const totalAllocated = Object.values(allocationsMap).reduce((a, b) => a + b, 0);
                const remaining = totalFunds - totalAllocated;
                const isOverAllocated = remaining < -0.01;

                return (
                  <div className="pt-2 border-t border-primary/20 flex items-center justify-between text-xs font-bold">
                    <span className="text-muted-foreground">Summary:</span>
                    <div className="flex gap-3 text-[11px]">
                      <span className="text-foreground">Allocated: {formatRupiah(totalAllocated)}</span>
                      <span className={isOverAllocated ? "text-destructive font-extrabold" : "text-emerald-500"}>
                        {isOverAllocated ? `Over by ${formatRupiah(Math.abs(remaining))}` : `Unallocated: ${formatRupiah(remaining)}`}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Explicit Remember Payer Option */}
          {selectedBankRows.length > 0 && selectedSales.length > 0 && (
            <div className="flex items-start gap-3 p-3 bg-muted/40 border border-border rounded-xl">
              <Checkbox
                id="rememberPayerCheck"
                checked={rememberPayer}
                onCheckedChange={(checked) => setRememberPayer(Boolean(checked))}
                className="mt-0.5 shrink-0"
              />
              <Label htmlFor="rememberPayerCheck" className="text-xs font-semibold text-foreground cursor-pointer select-none block">
                Remember payer account for {selectedSales.length === 1 ? selectedSales[0].customer : "selected customer(s)"}
                <span className="block text-[11px] text-muted-foreground font-normal mt-0.5">
                  Explicitly maps the bank sender name so future statements from this payer automatically match this customer.
                </span>
              </Label>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-border">
            <Button type="button" variant="outline" onClick={() => setManualMatchModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={selectedSales.length === 0 || actionLoading}
              onClick={handleConfirmBatchMatch}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-2 shadow-md"
            >
              {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Confirm Batch Assignment
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add Row Modal */}
      <Modal isOpen={addModalOpen} onClose={() => setAddModalOpen(false)} title="Add Manual Statement Entry">
        <form onSubmit={handleSubmit(handleAddSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">Transaction Date</Label>
            <Input
              type="date"
              defaultValue={new Date().toISOString().split("T")[0]}
              {...register("tanggal", { required: true })}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">Description / Memo</Label>
            <Input
              type="text"
              placeholder="e.g. SLP/INV/0426/0207 SORIN MAHARASA PT"
              {...register("keterangan", { required: true })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground">Masuk (Inflow CR)</Label>
              <Input
                type="number"
                placeholder="0"
                {...register("masuk")}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground">Keluar (Outflow DB)</Label>
              <Input
                type="number"
                placeholder="0"
                {...register("keluar")}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">Account Category</Label>
            <SimpleSelect
              value={watch("account") || "AR"}
              onValueChange={(val) => setValue("account", val)}
              options={[
                { value: "AR", label: "AR (Account Receivable / Sales)" },
                { value: "AP", label: "AP (Account Payable / Purchases)" },
                { value: "Biaya", label: "Biaya (Operational Expenses)" },
                { value: "Biaya PS", label: "Biaya PS (Shareholder / Admin Fees)" },
                { value: "CB", label: "CB (Cash Bank / Payroll)" },
                { value: "Komisi", label: "Komisi (Commissions)" },
              ]}
            />
          </div>

          <FormFooter
            onCancel={() => setAddModalOpen(false)}
            submitLabel="Save Entry"
            loading={actionLoading}
          />
        </form>
      </Modal>

      {/* Upload Statement File Modal */}
      <Modal
        isOpen={uploadModalOpen}
        onClose={() => {
          setUploadModalOpen(false);
          setUploadFile(null);
          setIsDragging(false);
        }}
        title="Upload BCA Statement"
      >
        <div className="space-y-4">
          {/* Drag & Drop File Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) setUploadFile(file);
            }}
            onClick={() => document.getElementById("statement-file-input")?.click()}
            className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2.5 ${
              isDragging
                ? "border-primary bg-primary/10"
                : uploadFile
                ? "border-emerald-500/50 bg-emerald-500/5"
                : "border-border hover:border-primary/50 hover:bg-muted/30"
            }`}
          >
            <input
              id="statement-file-input"
              type="file"
              accept=".csv, .xlsx, .xls"
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              className="hidden"
            />
            {uploadFile ? (
              <div className="flex items-center gap-3 w-full justify-between px-3.5 py-2.5 bg-background border border-border rounded-xl">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="text-left truncate">
                    <p className="text-xs font-bold text-foreground truncate">{uploadFile.name}</p>
                    <p className="text-[11px] text-muted-foreground">{(uploadFile.size / 1024).toFixed(1)} KB</p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    setUploadFile(null);
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <>
                <div className="p-3 bg-primary/10 text-primary rounded-full">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-bold text-foreground">Click or drag & drop statement file</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Supports BCA KlikBCA CSV & Bank PT XLSX</p>
                </div>
              </>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setUploadModalOpen(false);
                setUploadFile(null);
                setIsDragging(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!uploadFile || actionLoading}
              onClick={() => handleUpload(false)}
              title="Upload file into ledger without matching invoices"
            >
              Upload Only
            </Button>
            <Button
              type="button"
              disabled={!uploadFile || actionLoading}
              onClick={() => handleUpload(true)}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-1.5 shadow-md"
              title="Upload file and run automatic reconciliation immediately"
            >
              {actionLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
              )}
              Upload & Auto-Match
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
