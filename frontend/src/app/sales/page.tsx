"use client";

import { useEffect, useState } from "react";
import { useAppStore, Sale } from "@/lib/store";
import { api } from "@/lib/api";
import { Table } from "@/components/Table";
import { Modal } from "@/components/Modal";
import { useTranslation } from "@/lib/i18n";
import { useForm, useFieldArray } from "react-hook-form";
import {
  Plus,
  Edit2,
  Trash2,
  FileSpreadsheet,
  Filter,
  Printer,
  Download,
  FileText,
  Eye,
} from "lucide-react";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table as ShadcnTable,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import {
  ConfirmDialog,
  FeedbackAlerts,
  FormFooter,
  PageHeader,
  RowActions,
  SimpleSelect,
} from "@/components/shared";

interface SaleItemInput {
  kode_unik?: string;
  no_urut: number;
  kode_barang: string;
  barang: string;
  satuan_kemasan: number;
  qty_kg: number;
  harga_inc: number | null;
  harga_exc: number | null;
  total_include: number;
  ppn: number;
  catatan2?: string;
  
  // Fields to preserve if existing
  bagi_hasil?: string | null;
  tgl_bayar_1?: string | null;
  nilai_bayar_1?: number | null;
  terbayar?: number;
  sisa?: number;
  status_tempo?: string;
}

interface InvoiceFormInput {
  tgl: string;
  no_sj_inv: string;
  id: string;
  customer: string;
  npwp: string;
  tempo: number;
  jatuh_tempo: string;
  catatan: string;
  fp: string;
  terbayar: number;
  items: SaleItemInput[];
}

export default function SalesPage() {
  const { t, formatCurrency } = useTranslation();
  const { sales, customers, products, role, setSales } = useAppStore();
  const currentYear = String(new Date().getFullYear());
  const previousYear = String(new Date().getFullYear() - 1);
  const isAdmin = role === "admin";
  const [data, setData] = useState<Sale[]>(sales);
  const [activeTab, setActiveTab] = useState<"pt" | "non-pt">("pt");
  const [selectedYear, setSelectedYear] = useState<string>(isAdmin ? currentYear : "2024");

  useEffect(() => {
    if (isAdmin && selectedYear !== currentYear && selectedYear !== previousYear) {
      setSelectedYear(currentYear);
    }
  }, [isAdmin, currentYear, previousYear, selectedYear]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedInvoiceNumber, setSelectedInvoiceNumber] = useState<string | null>(null);
  const [deletedItemCodes, setDeletedItemCodes] = useState<string[]>([]);
  const [actionLoading, setActionLoading] = useState(false);
  const [invoiceLimitError, setInvoiceLimitError] = useState<string | null>(null);

  // View Modal state
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewInvoiceNo, setViewInvoiceNo] = useState<string | null>(null);
  const [viewByKodeUnik, setViewByKodeUnik] = useState(false);

  const handleViewInvoice = (id: string, isByKodeUnik: boolean = false) => {
    setViewInvoiceNo(id);
    setViewByKodeUnik(isByKodeUnik);
    setViewModalOpen(true);
  };

  // Form setup
  const { register, control, handleSubmit, reset, watch, setValue } = useForm<InvoiceFormInput>({
    defaultValues: {
      tgl: new Date().toISOString().split("T")[0],
      no_sj_inv: "",
      id: "",
      customer: "",
      npwp: "",
      tempo: 30,
      jatuh_tempo: "",
      catatan: "",
      fp: "T",
      terbayar: 0,
      items: [],
    }
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  // Watch fields for calculations
  const watchedDate = watch("tgl");
  const watchedTempo = watch("tempo");
  const watchedItems = watch("items");
  const watchedTerbayar = watch("terbayar");

  const PPN_RATE = 1.11;
  const calcExcFromInc = (inc: number) => Math.round((inc / PPN_RATE) * 100) / 100;
  const calcIncFromExc = (exc: number) => Math.round(exc * PPN_RATE * 100) / 100;

  // Recalculate invoice summaries in real-time
  const totalInclude = watchedItems?.reduce((sum, item) => sum + (Number(item.qty_kg) * Number(item.harga_inc) || 0), 0) || 0;
  const totalExc =
    activeTab === "non-pt"
      ? 0
      : watchedItems?.reduce((sum, item) => {
          const qty = Number(item.qty_kg) || 0;
          const inc = Number(item.harga_inc) || 0;
          const exc = Number(item.harga_exc) || (inc > 0 ? calcExcFromInc(inc) : 0);
          return sum + qty * exc;
        }, 0) || 0;
  const totalPpn = activeTab === "non-pt" ? 0 : Math.max(0, Math.round((totalInclude - totalExc) * 100) / 100);
  const totalSisa = Math.max(0, totalInclude - (Number(watchedTerbayar) || 0));
  const statusTempo = totalSisa === 0 ? "Lunas" : "Belum Lunas";

  // Watch for invoice items length changes to enforce 12 items limit
  useEffect(() => {
    if (fields.length > 12) {
      setInvoiceLimitError("An invoice cannot have more than 12 items.");
    } else {
      setInvoiceLimitError(null);
    }
  }, [fields.length]);

  // Auto Invoice Number generation on Date change (for new invoices)
  useEffect(() => {
    if (!modalOpen || selectedInvoiceNumber) return;

    if (watchedDate) {
      try {
        const dateObj = new Date(watchedDate);
        if (!isNaN(dateObj.getTime())) {
          const allRecords = [...sales, ...data];
          if (activeTab === "non-pt") {
            const yyyy = String(dateObj.getFullYear());
            const regex = new RegExp(`^INV/${yyyy}/(\\d{4})$`);
            let maxNum = 0;
            allRecords.forEach((s) => {
              if (s.no_sj_inv) {
                const match = s.no_sj_inv.match(regex);
                if (match) {
                  const num = parseInt(match[1], 10);
                  if (!isNaN(num) && num > maxNum) {
                    maxNum = num;
                  }
                }
              }
            });
            const nextNumStr = String(maxNum + 1).padStart(4, "0");
            setValue("no_sj_inv", `INV/${yyyy}/${nextNumStr}`);
          } else {
            const mm = String(dateObj.getMonth() + 1).padStart(2, "0");
            const yy = String(dateObj.getFullYear()).substring(2, 4);
            const mmyy = `${mm}${yy}`;

            // Enforce yearly sequence: match SLP/INV/??[yy]/XXXX
            const regex = new RegExp(`^SLP/INV/\\d{2}${yy}/(\\d{4})$`);
            let maxNum = 0;
            allRecords.forEach((s) => {
              if (s.no_sj_inv) {
                const match = s.no_sj_inv.match(regex);
                if (match) {
                  const num = parseInt(match[1], 10);
                  if (!isNaN(num) && num > maxNum) {
                    maxNum = num;
                  }
                }
              }
            });

            const nextNumStr = String(maxNum + 1).padStart(4, "0");
            setValue("no_sj_inv", `SLP/INV/${mmyy}/${nextNumStr}`);
          }
        }
      } catch {
        // Leave invoice number empty for manual entry if generation fails
      }
    }
  }, [watchedDate, modalOpen, selectedInvoiceNumber, activeTab, sales, data, setValue]);

  // Auto calculate Jatuh Tempo based on Date and Tempo
  useEffect(() => {
    if (watchedDate && watchedTempo !== undefined) {
      try {
        const dateObj = new Date(watchedDate);
        if (!isNaN(dateObj.getTime())) {
          const days = Number(watchedTempo) || 0;
          const dueDateObj = new Date(dateObj.getTime() + days * 24 * 60 * 60 * 1000);
          setValue("jatuh_tempo", dueDateObj.toISOString().split("T")[0]);
        }
      } catch {
        // Ignore invalid date input
      }
    }
  }, [watchedDate, watchedTempo, setValue]);

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const effectiveYear = isAdmin
        ? (selectedYear === previousYear ? previousYear : currentYear)
        : selectedYear;
      let list: Sale[] = await api.sales.list(undefined, activeTab, effectiveYear);
      setSales(list);

      // Filter locally to be safe and consistent
      if (activeTab === "non-pt") {
        list = list.filter(
          (s) =>
            s.is_pt === false ||
            (s.is_pt === undefined &&
              (s.sumber === "non_pt" ||
                !s.no_sj_inv?.toUpperCase().startsWith("SLP/INV/")))
        );
      } else {
        list = list.filter(
          (s) =>
            s.is_pt === true ||
            (s.is_pt === undefined &&
              s.sumber !== "non_pt" &&
              !!s.no_sj_inv?.toUpperCase().startsWith("SLP/INV/"))
        );
      }

      if (effectiveYear) {
        list = list.filter((s) => s.tgl && s.tgl.substring(0, 4) === effectiveYear);
      }

      const sorted = [...list].sort((a, b) => new Date(b.tgl).getTime() - new Date(a.tgl).getTime());
      setData(sorted);
    } catch (err: any) {
      setError(err.message || "Failed to load sales journals.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedYear, role]);

  const openAddModal = () => {
    setSelectedInvoiceNumber(null);
    setDeletedItemCodes([]);
    setInvoiceLimitError(null);
    const firstActiveCustomer = customers.find((c) => c.is_active !== false) || customers[0];
    const defaultCustId = firstActiveCustomer?.customer_id || "";
    const defaultProdCode = products[0]?.kode_product || "";
    const latestPrice = findLatestPrice(defaultCustId, defaultProdCode);
    reset({
      tgl: new Date().toISOString().split("T")[0],
      no_sj_inv: "",
      id: defaultCustId,
      customer: firstActiveCustomer?.customer || "",
      npwp: firstActiveCustomer?.npwp_ktp || "",
      tempo: 30,
      jatuh_tempo: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      catatan: "",
      fp: activeTab === "non-pt" ? "F" : (firstActiveCustomer?.npwp_ktp?.trim() ? "T" : "F"),
      terbayar: 0,
      items: [
        {
          no_urut: 1,
          kode_barang: defaultProdCode,
          barang: products[0]?.nama_product || "",
          satuan_kemasan: products[0]?.kemasan_kg || 25,
          qty_kg: 0,
          harga_exc: latestPrice?.harga_exc ?? 0,
          harga_inc: latestPrice?.harga_inc ?? 0,
          total_include: 0,
          ppn: 0,
          catatan2: "",
        }
      ]
    });
    setModalOpen(true);
  };

  const handleEditInvoice = (invoiceNo: string) => {
    setSelectedInvoiceNumber(invoiceNo);
    setDeletedItemCodes([]);
    setInvoiceLimitError(null);

    const invoiceSales = sales
      .filter((s) => s.no_sj_inv === invoiceNo)
      .sort((a, b) => (Number(a.no_urut) || 0) - (Number(b.no_urut) || 0));

    if (invoiceSales.length > 0) {
      const first = invoiceSales[0];
      const totalPaid = invoiceSales.reduce((sum, s) => sum + (s.terbayar || 0), 0);
      
      reset({
        tgl: first.tgl,
        no_sj_inv: first.no_sj_inv,
        id: first.id,
        customer: first.customer,
        npwp: first.npwp || "",
        tempo: first.tempo,
        jatuh_tempo: first.jatuh_tempo,
        catatan: first.catatan || "",
        fp: first.fp || "T",
        terbayar: totalPaid,
        items: invoiceSales.map((s) => ({
          kode_unik: s.kode_unik,
          no_urut: s.no_urut,
          kode_barang: s.kode_barang,
          barang: s.barang,
          satuan_kemasan: s.satuan_kemasan,
          qty_kg: s.qty_kg,
          harga_inc: s.harga_inc,
          harga_exc: s.harga_exc ?? (activeTab === "non-pt" ? 0 : calcExcFromInc(s.harga_inc || 0)),
          total_include: s.total_include,
          ppn: s.ppn || 0,
          catatan2: s.catatan2 || "",
          terbayar: s.terbayar,
          sisa: s.sisa,
          status_tempo: s.status_tempo,
          bagi_hasil: s.bagi_hasil || "",
          tgl_bayar_1: s.tgl_bayar_1 || "",
          nilai_bayar_1: s.nilai_bayar_1 || 0,
        })),
      });
      setModalOpen(true);
    }
  };

  const findLatestPrice = (
    customerId: string,
    productCode: string
  ): { harga_inc: number; harga_exc: number } | null => {
    if (!productCode) return null;
    const pool = [...sales, ...data].filter(
      (s) => s.kode_barang === productCode && (Number(s.harga_inc) > 0 || Number(s.harga_exc) > 0)
    );
    if (pool.length === 0) return null;
    const customerMatches = customerId ? pool.filter((s) => s.id === customerId) : [];
    const candidates = customerMatches.length > 0 ? customerMatches : pool;
    const sorted = [...candidates].sort((a, b) => {
      const dateA = new Date(a.tgl).getTime();
      const dateB = new Date(b.tgl).getTime();
      if (dateA !== dateB) return dateB - dateA;
      return b.kode_unik.localeCompare(a.kode_unik);
    });
    const best = sorted[0];
    const inc =
      Number(best.harga_inc) > 0
        ? Number(best.harga_inc)
        : calcIncFromExc(Number(best.harga_exc) || 0);
    const exc =
      activeTab === "non-pt"
        ? 0
        : Number(best.harga_exc) > 0
        ? Number(best.harga_exc)
        : calcExcFromInc(inc);
    return { harga_inc: inc, harga_exc: exc };
  };

  const handleCustomerChange = (custId: string) => {
    const cust = customers.find((c) => c.customer_id === custId);
    if (cust) {
      setValue("customer", cust.customer);
      setValue("npwp", cust.npwp_ktp);
      if (activeTab === "pt" && !selectedInvoiceNumber) {
        setValue("fp", cust.npwp_ktp && cust.npwp_ktp.trim() ? "T" : "F");
      }
      
      // Auto pre-fill last price for any items currently in the form
      const items = watch("items") || [];
      items.forEach((item, index) => {
        if (item.kode_barang) {
          const price = findLatestPrice(custId, item.kode_barang);
          if (price !== null) {
            setValue(`items.${index}.harga_inc`, price.harga_inc);
            setValue(`items.${index}.harga_exc`, price.harga_exc);
          }
        }
      });
    }
  };

  const handleDelete = async (code: string) => {
    if (!confirm("Are you sure you want to delete this invoice record?")) return;
    setError(null);
    setSuccess(null);
    try {
      if (role === "admin") {
        throw new Error("Access Denied: Only Master role accounts can delete invoice journals.");
      }
      setIsLoading(true);
      await api.sales.delete(code);
      setSuccess("Invoice deleted successfully.");
      loadData();
    } catch (err: any) {
      setError(err.message || "Delete failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const onSubmit = async (formData: InvoiceFormInput) => {
    if (formData.items.length === 0) {
      setError("An invoice must contain at least one item.");
      return;
    }
    if (formData.items.length > 12) {
      setError("An invoice cannot exceed 12 items.");
      return;
    }

    // Quality of life: validate that order quantity is at least the SAK/DRUM/UNIT packaging size
    for (let i = 0; i < formData.items.length; i++) {
      const item = formData.items[i];
      const qty = Number(item.qty_kg) || 0;
      const kemasan = Number(item.satuan_kemasan) || 0;
      if (qty < kemasan) {
        setError(`Item #${i + 1} (${item.barang || item.kode_barang}): Order quantity (${qty} kg) must be at least one full packaging unit (${kemasan} kg).`);
        return;
      }
    }

    setActionLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const totalPaid = Number(formData.terbayar) || 0;
      let paidRemaining = totalPaid;
      const isNonPT = activeTab === "non-pt";
      const processedItems = formData.items.map((item, idx) => {
        const qty = Number(item.qty_kg) || 0;
        const rawInc = Number(item.harga_inc) || 0;
        const rawExc = Number(item.harga_exc) || 0;
        const inc = rawInc > 0 ? rawInc : (rawExc > 0 ? calcIncFromExc(rawExc) : 0);
        const exc = isNonPT ? null : (rawExc > 0 ? rawExc : calcExcFromInc(inc));
        const itemTotal = Math.round(qty * inc * 100) / 100;
        const ppnVal = isNonPT ? null : Math.round(Math.max(0, itemTotal - qty * (exc || 0)) * 100) / 100;
        
        const itemPaid = Math.min(itemTotal, paidRemaining);
        const itemSisa = Math.max(0, itemTotal - itemPaid);
        paidRemaining = Math.max(0, paidRemaining - itemPaid);
        
        const no_urut = idx + 1;
        const no_sj_inv = formData.no_sj_inv;
        const kode_unik = item.kode_unik || `${no_sj_inv}-${no_urut}`;

        const saleRecord: Sale = {
          kode_unik,
          tgl: formData.tgl,
          no_sj_inv,
          id: formData.id,
          customer: formData.customer,
          no_urut,
          kode_barang: item.kode_barang,
          barang: item.barang,
          satuan_kemasan: Number(item.satuan_kemasan),
          qty_kg: qty,
          harga_exc: exc,
          harga_inc: inc,
          total_include: itemTotal,
          nilai_lain: null,
          ppn: ppnVal,
          tempo: Number(formData.tempo),
          jatuh_tempo: formData.jatuh_tempo,
          tgl_bayar_1: item.tgl_bayar_1 || (itemPaid > 0 ? formData.tgl : null),
          nilai_bayar_1: item.nilai_bayar_1 || (itemPaid > 0 ? itemPaid : null),
          sisa: itemSisa,
          terbayar: itemPaid,
          status_tempo: itemSisa === 0 ? "Lunas" : "Belum Lunas",
          bagi_hasil: item.bagi_hasil || null,
          npwp: formData.npwp,
          catatan: formData.catatan,
          catatan2: item.catatan2 || null,
          fp: isNonPT ? "F" : formData.fp,
          is_pt: !isNonPT,
        };

        return saleRecord;
      });

      // 1. Process deletions
      if (selectedInvoiceNumber) {
        for (const code of deletedItemCodes) {
          await api.sales.delete(code);
        }
      }

      // 2. Create or Update items
      for (const record of processedItems) {
        const exists = sales.some((s) => s.kode_unik === record.kode_unik);
        if (exists) {
          await api.sales.update(record.kode_unik, record);
        } else {
          await api.sales.create(record);
        }
      }

      setSuccess(
        selectedInvoiceNumber
          ? `Invoice ${formData.no_sj_inv} updated successfully.`
          : `Invoice ${formData.no_sj_inv} created successfully.`
      );
      setModalOpen(false);
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to save invoice record.");
    } finally {
      setActionLoading(false);
    }
  };

  const formatRupiah = (num: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(num);
  };

  const exportSingleInvoiceToExcel = (sale: Sale) => {
    const detailData = [
      { "Invoice Parameter": "Invoice Unique Code", "Value": sale.kode_unik },
      { "Invoice Parameter": "SJ Invoice Number", "Value": sale.no_sj_inv },
      { "Invoice Parameter": "Date Issued", "Value": sale.tgl },
      { "Invoice Parameter": "Due Date", "Value": sale.jatuh_tempo },
      { "Invoice Parameter": "Customer Name", "Value": sale.customer },
      { "Invoice Parameter": "Customer ID", "Value": sale.id },
      { "Invoice Parameter": "Customer NPWP", "Value": sale.npwp || "" },
      { "Invoice Parameter": "Product SKU", "Value": sale.kode_barang },
      { "Invoice Parameter": "Product Name", "Value": sale.barang },
      { "Invoice Parameter": "Packaging Size (kg)", "Value": sale.satuan_kemasan },
      { "Invoice Parameter": "Quantity (kg)", "Value": sale.qty_kg },
      { "Invoice Parameter": "Price Exc. PPN", "Value": sale.harga_exc },
      { "Invoice Parameter": "Price Inc. PPN", "Value": sale.harga_inc },
      { "Invoice Parameter": "PPN (Tax)", "Value": sale.ppn || 0 },
      { "Invoice Parameter": "Total (Inc. PPN)", "Value": sale.total_include },
      ...(!isAdmin
        ? [
            { "Invoice Parameter": "Amount Paid", "Value": sale.terbayar },
            { "Invoice Parameter": "Balance (Sisa)", "Value": sale.sisa },
            { "Invoice Parameter": "Status", "Value": sale.status_tempo },
          ]
        : []),
      { "Invoice Parameter": "Catatan", "Value": sale.catatan || "" },
      { "Invoice Parameter": "Faktur Pajak", "Value": sale.fp || "T" },
    ];

    const worksheet = XLSX.utils.json_to_sheet(detailData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Invoice details");
    XLSX.writeFile(workbook, `Invoice_${sale.kode_unik.replace(/\//g, "_")}.xlsx`);
  };

  const exportInvoiceListToExcel = () => {
    const formatted = data.map((item) => ({
      "Invoice Code": item.kode_unik,
      "SJ Inv": item.no_sj_inv,
      "Date": item.tgl,
      "Customer": item.customer,
      "Product": item.barang,
      "Qty (kg)": item.qty_kg,
      "Price Exc.": item.harga_exc,
      "Price Inc.": item.harga_inc,
      "Total Inc.": item.total_include,
      ...(!isAdmin
        ? {
            "Paid": item.terbayar,
            "Sisa": item.sisa,
            "Status": item.status_tempo,
          }
        : {}),
      "Faktur Pajak": item.fp,
    }));

    const worksheet = XLSX.utils.json_to_sheet(formatted);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Sales Journal");
    XLSX.writeFile(workbook, "Sales_Invoices_Journal.xlsx");
  };

  const columns = [
    {
      header: t.sales.invoiceNo,
      sortKey: "no_sj_inv" as keyof Sale,
      accessor: (item: Sale) => (
        <div className="flex flex-col text-left">
          {item.no_sj_inv ? (
            <>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => handleViewInvoice(item.no_sj_inv, false)}
                className="h-auto p-0 text-left font-semibold justify-start"
              >
                {item.no_sj_inv}
              </Button>
              <span className="text-[10px] text-muted-foreground font-mono tracking-tight mt-0.5">
                Code: {item.kode_unik}
              </span>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => handleViewInvoice(item.kode_unik, true)}
                className="h-auto p-0 text-left font-semibold justify-start"
              >
                {item.kode_unik}
              </Button>
              <span className="text-[10px] text-slate-450 dark:text-slate-500 font-mono tracking-tight mt-0.5">
                SJ: -
              </span>
            </>
          )}
        </div>
      ),
    },
    {
      header: t.sales.date,
      sortKey: "tgl" as keyof Sale,
      accessor: (item: Sale) => (
        <div className="flex flex-col text-left">
          <span className="font-medium text-slate-700 dark:text-slate-330">{item.tgl}</span>
          <span className="text-[10px] font-semibold text-foreground uppercase mt-0.5">
            Year: {item.tgl ? item.tgl.substring(0, 4) : "-"}
          </span>
        </div>
      ),
    },
    {
      header: t.sales.customer,
      sortKey: "customer" as keyof Sale,
      accessor: (item: Sale) => (
        <div className="flex flex-col text-left">
          <span className="font-semibold text-slate-900 dark:text-slate-100">{item.customer}</span>
          <span className="text-[10px] font-mono text-slate-400">ID: {item.id}</span>
        </div>
      ),
    },
    {
      header: `${t.sales.item} / ${t.sales.qtyKg}`,
      sortKey: "barang" as keyof Sale,
      accessor: (item: Sale) => (
        <div className="flex flex-col text-left">
          <span className="font-medium text-slate-850 dark:text-slate-200">{item.barang}</span>
          <span className="text-[10px] text-slate-450 mt-0.5">
            {item.qty_kg} kg ({item.satuan_kemasan}kg {item.kode_barang})
          </span>
        </div>
      ),
    },
    {
      header: t.sales.totalInc,
      sortKey: "total_include" as keyof Sale,
      accessor: (item: Sale) => (
        <span className="font-bold text-slate-850 dark:text-slate-150">
          {formatCurrency(item.total_include)}
        </span>
      ),
    },
    ...(!isAdmin
      ? [
          {
            header: `${t.sales.paidAmount} / ${t.sales.remainingAmount}`,
            sortKey: "terbayar" as keyof Sale,
            accessor: (item: Sale) => (
              <div className="flex flex-col text-right">
                <span className="font-semibold text-accent-green">{formatCurrency(item.terbayar)}</span>
                <span className="text-[10px] font-semibold text-accent-amber mt-0.5">
                  {t.sales.remainingAmount}: {formatCurrency(item.sisa)}
                </span>
              </div>
            ),
          },
        ]
      : []),
    {
      header: `${t.sales.taxInvoice} / ${t.sales.tempoDays}`,
      sortKey: "tempo" as keyof Sale,
      accessor: (item: Sale) => (
        <div className="flex items-center gap-2">
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
              item.fp === "T"
                ? "bg-blue-500/10 border-blue-500/20 text-accent-blue"
                : "bg-slate-100 dark:bg-slate-800 border-card-border text-slate-400"
            }`}
          >
            FP:{item.fp || "F"}
          </span>
          <span className="text-xs text-slate-450 dark:text-slate-500">{item.tempo} {t.dashboard.days}</span>
        </div>
      ),
    },
    ...(!isAdmin
      ? [
          {
            header: t.common.status,
            sortKey: "status_tempo" as keyof Sale,
            accessor: (item: Sale) => {
              const isLunas = item.status_tempo === "Lunas";
              return (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider
                    ${
                      isLunas
                        ? "bg-emerald-500/10 border-emerald-500/20 text-accent-green"
                        : "bg-amber-500/10 border-amber-500/20 text-accent-amber"
                    }`}
                >
                  {isLunas ? t.sales.paid : t.sales.unpaid}
                </span>
              );
            },
          },
        ]
      : []),
  ];

  const viewInvoiceItems = viewInvoiceNo
    ? sales
        .filter((s) =>
          viewByKodeUnik
            ? s.kode_unik === viewInvoiceNo
            : s.no_sj_inv === viewInvoiceNo
        )
        .sort((a, b) => (Number(a.no_urut) || 0) - (Number(b.no_urut) || 0))
    : [];

  const firstViewItem = viewInvoiceItems[0];
  const viewGrandTotal = viewInvoiceItems.reduce((sum, item) => sum + (item.total_include || 0), 0);
  const viewTotalPaid = viewInvoiceItems.reduce((sum, item) => sum + (item.terbayar || 0), 0);
  const viewTotalSisa = viewInvoiceItems.reduce((sum, item) => sum + (item.sisa || 0), 0);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title={t.sales.title}
        subtitle={t.sales.subtitle}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={exportInvoiceListToExcel}
              className="gap-2"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
              <span>{t.common.export} (.xlsx)</span>
            </Button>
            <Button onClick={openAddModal} className="gap-2">
              <Plus className="w-4 h-4" />
              <span>{t.sales.addNew}</span>
            </Button>
          </>
        }
      />

      {/* Tab Switcher */}
      <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as "pt" | "non-pt")}>
        <TabsList>
          <TabsTrigger value="pt">PT Invoices</TabsTrigger>
          <TabsTrigger value="non-pt">Non-PT Invoices</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Filter and controls */}
      <div className="flex items-center gap-2">
        <Filter className="w-4 h-4 text-muted-foreground shrink-0" />
        <span className="text-xs text-muted-foreground font-medium">{t.common.filter} Year:</span>
        <div className="flex items-center gap-1.5">
          {(isAdmin
            ? [previousYear, currentYear]
            : Array.from(new Set(["2022", "2023", "2024", "2025", "2026", currentYear])).sort()
          ).map((yr) => (
            <Button
              key={yr}
              size="sm"
              variant={selectedYear === yr ? "default" : "outline"}
              onClick={() => setSelectedYear(yr)}
              className="h-7 px-3 text-xs"
            >
              {isAdmin && yr === previousYear ? `${yr} (Unsettled)` : yr}
            </Button>
          ))}
        </div>
      </div>

      <FeedbackAlerts error={error} success={success} />

      {/* Table grid */}
      <Table
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder="Search invoices by invoice code or customer..."
        searchFilter={(item, query) =>
          (item.kode_unik ? item.kode_unik.toLowerCase().includes(query.toLowerCase()) : false) ||
          (item.customer ? item.customer.toLowerCase().includes(query.toLowerCase()) : false) ||
          (item.no_sj_inv ? item.no_sj_inv.toLowerCase().includes(query.toLowerCase()) : false)
        }
        actions={(item) => (
          <RowActions
            onEdit={isAdmin && selectedYear === previousYear ? undefined : () => handleEditInvoice(item.no_sj_inv)}
            onDelete={() => handleDelete(item.kode_unik)}
            deleteDisabled={role === "admin"}
            editTitle="Edit Invoice"
            deleteTitle={role === "admin" ? "Master Only feature" : "Delete Record"}
          >
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => handleViewInvoice(item.no_sj_inv || item.kode_unik, !item.no_sj_inv)}
              title="View Invoice Items"
            >
              <Eye className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => window.open(`/sales/print/faktur?invoiceNo=${encodeURIComponent(item.no_sj_inv)}`, "_blank")}
              title="Print Faktur (Invoice)"
            >
              <Printer className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => window.open(`/sales/print/sj-tt?invoiceNo=${encodeURIComponent(item.no_sj_inv)}`, "_blank")}
              title="Print SJ + TT (Delivery)"
            >
              <FileText className="w-3.5 h-3.5 text-blue-500" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => exportSingleInvoiceToExcel(item)}
              title="Export to Excel (.xlsx)"
            >
              <Download className="w-3.5 h-3.5" />
            </Button>
          </RowActions>
        )}
      />

      {/* Add / Edit invoice Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={selectedInvoiceNumber ? `Edit Sales Invoice: ${selectedInvoiceNumber}` : "Create Sales Invoice"}
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <FeedbackAlerts error={invoiceLimitError} />

          <div className="space-y-4">
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider border-b border-border-custom pb-1.5">
              Invoice Header Info
            </h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="no_sj_inv">SJ Invoice Number</Label>
                <Input
                  id="no_sj_inv"
                  type="text"
                  required
                  readOnly={!!selectedInvoiceNumber}
                  placeholder={activeTab === "non-pt" ? "e.g. INV/2026/0001" : "e.g. SLP/INV/0126/0001"}
                  {...register("no_sj_inv")}
                  className={selectedInvoiceNumber ? "cursor-not-allowed bg-muted text-muted-foreground" : ""}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tgl">Date</Label>
                <Input
                  id="tgl"
                  type="date"
                  required
                  min={isAdmin ? `${currentYear}-01-01` : undefined}
                  max={isAdmin ? `${currentYear}-12-31` : undefined}
                  {...register("tgl")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cust_id">Customer ID</Label>
                <Input
                  id="cust_id"
                  type="text"
                  required
                  placeholder="Type or Select ID..."
                  list="sales-customers-list"
                  {...register("id", { required: true })}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="customer_name">Customer Name</Label>
                <Input
                  id="customer_name"
                  type="text"
                  required
                  placeholder="Customer Name..."
                  {...register("customer", { required: true })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="tempo">Credit Terms (Days)</Label>
                <Input
                  id="tempo"
                  type="number"
                  required
                  {...register("tempo", { valueAsNumber: true })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="jatuh_tempo">Jatuh Tempo (Due Date)</Label>
                <Input
                  id="jatuh_tempo"
                  type="date"
                  required
                  readOnly
                  {...register("jatuh_tempo")}
                  className="cursor-not-allowed bg-muted text-muted-foreground"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fp">Faktur Pajak (FP)</Label>
                <SimpleSelect
                  id="fp"
                  value={watch("fp") || "T"}
                  onValueChange={(val) => setValue("fp", val)}
                  className="font-semibold"
                  options={[
                    { value: "T", label: "True (T)" },
                    { value: "F", label: "False (F)" },
                  ]}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="npwp">Customer NPWP</Label>
                <Input
                  id="npwp"
                  type="text"
                  placeholder="NPWP"
                  {...register("npwp")}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="catatan">Delivery Notes (Catatan)</Label>
              <Textarea
                id="catatan"
                {...register("catatan")}
                rows={2}
                placeholder="e.g. Kirim ke Gudang Utama..."
              />
            </div>
          </div>

          {/* DYNAMIC FIELD ARRAY FOR INVOICE ITEMS */}
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
                Invoice Items List ({fields.length} of 12)
              </h4>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (fields.length >= 12) return;
                  const defaultProdCode = products[0]?.kode_product || "";
                  const latestPrice = findLatestPrice(watch("id"), defaultProdCode);
                  append({
                    no_urut: fields.length + 1,
                    kode_barang: defaultProdCode,
                    barang: products[0]?.nama_product || "",
                    satuan_kemasan: products[0]?.kemasan_kg || 25,
                    qty_kg: 0,
                    harga_exc: latestPrice?.harga_exc ?? 0,
                    harga_inc: latestPrice?.harga_inc ?? 0,
                    total_include: 0,
                    ppn: 0,
                    catatan2: "",
                  });
                }}
                disabled={fields.length >= 12}
                className="gap-1 text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Item Row</span>
              </Button>
            </div>

            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {fields.map((field, index) => {
                const itemQty = Number(watchedItems?.[index]?.qty_kg) || 0;
                const itemInc = Number(watchedItems?.[index]?.harga_inc) || 0;
                const itemExc = Math.round((itemInc / 1.11) * 100) / 100;
                const itemTotal = Math.round(itemQty * itemInc * 100) / 100;

                return (
                  <div
                    key={field.id}
                    className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-3 relative"
                  >
                    <div className="flex justify-between items-center pb-1 border-b border-border/60">
                      <span className="text-xs font-bold text-foreground">Item #{index + 1}</span>
                      {fields.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            const itemCode = watchedItems?.[index]?.kode_unik;
                            if (itemCode) {
                              setDeletedItemCodes((prev) => [...prev, itemCode]);
                            }
                            remove(index);
                          }}
                          className="text-muted-foreground hover:text-destructive h-7 w-7"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Product SKU</Label>
                        <Input
                          type="text"
                          required
                          placeholder="SKU"
                          list="sales-products-list"
                          {...register(`items.${index}.kode_barang` as const, { required: true })}
                          onChange={(e) => {
                            const code = e.target.value;
                            setValue(`items.${index}.kode_barang`, code);
                            const matchingProd = products.find((p) => p.kode_product === code);
                            if (matchingProd) {
                              setValue(`items.${index}.barang`, matchingProd.nama_product);
                              setValue(`items.${index}.satuan_kemasan`, matchingProd.kemasan_kg);
                              
                              // Trigger price lookup for this customer + product combination
                              const currentCustId = watch("id");
                              const price = findLatestPrice(currentCustId, code);
                              if (price !== null) {
                                setValue(`items.${index}.harga_inc`, price.harga_inc);
                                setValue(`items.${index}.harga_exc`, price.harga_exc);
                              }
                            }
                          }}
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                      
                      <div className="space-y-1 sm:col-span-2">
                        <Label className="text-[11px]">Product Name</Label>
                        <Input
                          type="text"
                          required
                          placeholder="Product Name"
                          {...register(`items.${index}.barang` as const, { required: true })}
                          className="h-8 text-xs font-medium"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px]">Kemasan (kg)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          required
                          placeholder="25"
                          {...register(`items.${index}.satuan_kemasan` as const, { valueAsNumber: true })}
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Quantity (kg)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          required
                          placeholder="0"
                          {...register(`items.${index}.qty_kg` as const, { valueAsNumber: true })}
                          className="h-8 text-xs font-mono font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px]">Price Inc. PPN</Label>
                        {(() => {
                          const incField = register(`items.${index}.harga_inc` as const, { valueAsNumber: true });
                          return (
                            <Input
                              type="number"
                              step="0.01"
                              required
                              placeholder="0"
                              {...incField}
                              onChange={(e) => {
                                incField.onChange(e);
                                const val = parseFloat(e.target.value);
                                setValue(
                                  `items.${index}.harga_exc`,
                                  !isNaN(val) && activeTab !== "non-pt" ? calcExcFromInc(val) : 0
                                );
                              }}
                              className="h-8 text-xs font-mono font-bold text-foreground"
                            />
                          );
                        })()}
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px]">Price Exc. PPN</Label>
                        {(() => {
                          const excField = register(`items.${index}.harga_exc` as const, { valueAsNumber: true });
                          return (
                            <Input
                              type="number"
                              step="0.01"
                              disabled={activeTab === "non-pt"}
                              placeholder={activeTab === "non-pt" ? "-" : "0"}
                              {...excField}
                              onChange={(e) => {
                                excField.onChange(e);
                                const val = parseFloat(e.target.value);
                                if (!isNaN(val) && activeTab !== "non-pt") {
                                  setValue(`items.${index}.harga_inc`, calcIncFromExc(val));
                                } else if (activeTab !== "non-pt") {
                                  setValue(`items.${index}.harga_inc`, 0);
                                }
                              }}
                              className="h-8 text-xs font-mono text-muted-foreground"
                            />
                          );
                        })()}
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px]">Row Total (Inc)</Label>
                        <div className="h-8 px-2.5 flex items-center border border-input rounded-md bg-muted/60 text-xs font-mono font-bold text-foreground">
                          {itemTotal ? formatRupiah(itemTotal) : "-"}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px]">Internal Row Remark (Catatan 2)</Label>
                      <Input
                        type="text"
                        placeholder="Internal notes for this item row..."
                        {...register(`items.${index}.catatan2` as const)}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                );
              })}
              {fields.length === 0 && (
                <div className="text-center py-8 text-muted-foreground border border-dashed border-border rounded-xl text-xs">
                  No items added. Click "Add Item Row" to list goods.
                </div>
              )}
            </div>
            <datalist id="sales-products-list">
              {products.map((p) => (
                <option key={p.kode_product} value={p.kode_product}>
                  {p.kode_product} — {p.nama_product}
                </option>
              ))}
            </datalist>
            <datalist id="sales-customers-list">
              {customers.filter((c) => c.is_active !== false).map((c) => (
                <option key={c.customer_id} value={c.customer_id}>
                  {c.customer_id} — {c.customer}
                </option>
              ))}
            </datalist>
          </div>

          {/* INVOICE SUMMARY SECTION */}
          <div className="bg-muted/30 p-4 rounded-xl border border-border space-y-4">
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider border-b border-border pb-1.5">
              Invoice Pricing Summary
            </h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-muted-foreground">Total DPP (Exc. PPN)</Label>
                <div className="px-3 py-2 border border-border rounded-xl bg-muted text-sm font-medium text-muted-foreground">
                  {formatRupiah(totalExc)}
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-muted-foreground">PPN (Tax 11%)</Label>
                <div className="px-3 py-2 border border-border rounded-xl bg-muted text-sm font-medium text-muted-foreground">
                  {formatRupiah(totalPpn)}
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-bold text-foreground">Grand Total (Inc. PPN)</Label>
                <div className="px-3 py-2 border border-border rounded-xl bg-muted text-sm font-bold text-foreground">
                  {formatRupiah(totalInclude)}
                </div>
              </div>
            </div>

            {!isAdmin && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-border pt-3.5">
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-muted-foreground">Amount Paid (Terbayar IDR)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0"
                    {...register("terbayar", { valueAsNumber: true })}
                    className="font-bold text-emerald-600 dark:text-emerald-400"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-muted-foreground">Balance Remaining (Sisa IDR)</Label>
                  <div className="px-3 py-2 border border-border rounded-xl bg-muted text-sm font-bold text-amber-600 dark:text-amber-400">
                    {formatRupiah(totalSisa)}
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold text-muted-foreground">Settlement Status</Label>
                  <div className="px-3 py-2 border border-border rounded-xl bg-muted text-sm uppercase tracking-wider font-bold">
                    <span className={statusTempo === "Lunas" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}>
                      {statusTempo}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <FormFooter
            onCancel={() => setModalOpen(false)}
            submitLabel={selectedInvoiceNumber ? "Update Invoice" : "Create Invoice"}
            loading={actionLoading}
            disabled={!!invoiceLimitError}
          />
        </form>
      </Modal>

      {/* View Invoice Items Modal */}
      <Modal
        isOpen={viewModalOpen}
        onClose={() => {
          setViewModalOpen(false);
          setViewInvoiceNo(null);
          setViewByKodeUnik(false);
        }}
        title={viewByKodeUnik ? `Sales Record Details: ${viewInvoiceNo || ""}` : `Invoice Details: ${viewInvoiceNo || ""}`}
        maxWidth="max-w-4xl"
      >
        <div className="space-y-6">
          {viewInvoiceItems.length > 0 && firstViewItem ? (
            <>
              {/* Header Info */}
              <div className="bg-slate-50 dark:bg-zinc-900/50 p-4 rounded-xl border border-border-custom">
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider border-b border-border-custom pb-1.5 mb-3">
                  Invoice Header Details
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="text-slate-400 font-semibold block">Customer:</span>
                    <span className="font-bold text-foreground">{firstViewItem.customer}</span>
                    <span className="text-[10px] text-slate-450 font-mono block">ID: {firstViewItem.id}</span>
                    {firstViewItem.npwp && (
                      <span className="text-[10px] text-slate-450 font-mono block">NPWP: {firstViewItem.npwp}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold block">Date Issued:</span>
                    <span className="font-medium text-foreground">{firstViewItem.tgl}</span>
                    <span className="text-slate-400 font-semibold block mt-2">Due Date:</span>
                    <span className="font-medium text-foreground">{firstViewItem.jatuh_tempo} ({firstViewItem.tempo} days)</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold block">Faktur Pajak:</span>
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold border mt-0.5 ${
                        firstViewItem.fp === "T"
                          ? "bg-blue-500/10 border-blue-500/20 text-accent-blue"
                          : "bg-slate-100 dark:bg-slate-800 border-card-border text-slate-400"
                      }`}
                    >
                      FP: {firstViewItem.fp || "F"}
                    </span>
                    {!isAdmin && (
                      <>
                        <span className="text-slate-400 font-semibold block mt-2">Payment Status:</span>
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider mt-0.5 ${
                            viewTotalSisa === 0
                              ? "bg-emerald-500/10 border-emerald-500/20 text-accent-green"
                              : "bg-amber-500/10 border-amber-500/20 text-accent-amber"
                          }`}
                        >
                          {viewTotalSisa === 0 ? "Lunas" : "Belum Lunas"}
                        </span>
                      </>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold block">Delivery Remarks:</span>
                    <p className="text-slate-650 dark:text-slate-350 italic mt-0.5">
                      {firstViewItem.catatan || "No custom delivery notes."}
                    </p>
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-border rounded-xl overflow-hidden bg-card">
                <ShadcnTable className="text-xs">
                  <TableHeader>
                    <TableRow className="text-muted-foreground uppercase tracking-wider font-semibold bg-muted/40 hover:bg-muted/40">
                      <TableHead className="h-9 px-3 w-12 text-center">No</TableHead>
                      <TableHead className="h-9 px-3">Item Code</TableHead>
                      <TableHead className="h-9 px-3">Product Description</TableHead>
                      <TableHead className="h-9 px-3 text-right">Qty (KG)</TableHead>
                      <TableHead className="h-9 px-3 text-right">Price Inc. PPN</TableHead>
                      <TableHead className="h-9 px-3 text-right">Total (Inc. PPN)</TableHead>
                      <TableHead className="h-9 px-3">Remarks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-foreground">
                    {viewInvoiceItems.map((item, idx) => (
                      <TableRow key={item.kode_unik || idx}>
                        <TableCell className="py-2.5 px-3 text-center text-muted-foreground">{item.no_urut}</TableCell>
                        <TableCell className="py-2.5 px-3 font-mono text-muted-foreground">{item.kode_unik}</TableCell>
                        <TableCell className="py-2.5 px-3">
                          <span className="font-semibold block">{item.barang}</span>
                          <span className="text-[10px] text-muted-foreground">{item.kode_barang} • Kemasan: {item.satuan_kemasan}kg</span>
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right font-medium">{item.qty_kg} kg</TableCell>
                        <TableCell className="py-2.5 px-3 text-right font-mono">{formatRupiah(item.harga_inc || 0)}</TableCell>
                        <TableCell className="py-2.5 px-3 text-right font-semibold font-mono">{formatRupiah(item.total_include)}</TableCell>
                        <TableCell className="py-2.5 px-3 text-muted-foreground italic">{item.catatan2 || "-"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </ShadcnTable>
              </div>

              {/* Price summary */}
              <div className="bg-slate-50 dark:bg-zinc-900/50 p-4 rounded-xl border border-border-custom space-y-3">
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider border-b border-border-custom pb-1.5">
                  {isAdmin ? "Invoice Pricing Summary" : "Payment and Balance Details"}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-bold">
                  <div>
                    <span className="text-slate-400 block font-semibold mb-1">Invoice Grand Total:</span>
                    <span className="text-sm font-black text-foreground">{formatRupiah(viewGrandTotal)}</span>
                  </div>
                  {!isAdmin && (
                    <>
                      <div>
                        <span className="text-slate-400 block font-semibold mb-1">Total Paid (Terbayar):</span>
                        <span className="text-sm font-bold text-accent-green">{formatRupiah(viewTotalPaid)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-semibold mb-1">Balance Remaining (Sisa):</span>
                        <span className="text-sm font-bold text-accent-amber">{formatRupiah(viewTotalSisa)}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-slate-400 text-xs">
              No items found for this invoice number.
            </div>
          )}

          {/* Close action */}
          <div className="pt-4 flex items-center justify-end border-t border-border-custom">
            <Button
              type="button"
              onClick={() => {
                setViewModalOpen(false);
                setViewInvoiceNo(null);
                setViewByKodeUnik(false);
              }}
            >
              Close Details
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
