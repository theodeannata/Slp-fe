"use client";

import { useState, useEffect, useMemo } from "react";
import { useAppStore, Sale, Purchase } from "@/lib/store";
import { api } from "@/lib/api";
import { useTranslation } from "@/lib/i18n";
import {
  FileText,
  Printer,
  Search,
  ClipboardList,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { FeedbackAlerts, PageHeader, SimpleSelect } from "@/components/shared";

const DEFAULT_VEHICLES = [
  { plate: "B 9608 BRV", label: "B 9608 BRV (Truck)" },
  { plate: "B 2035  PON", label: "B 2035  PON (Xenia Merah)" },
  { plate: "B 9362 TAQ", label: "B 9362 TAQ (GRANDMAX)" }
];

export default function InvoicingPage() {
  const { t, formatCurrency } = useTranslation();
  const { sales, purchasesPT, purchasesNonPT, isMockMode, role } = useAppStore();
  const currentYear = String(new Date().getFullYear());
  const isAdmin = role === "admin";
  const [activeCenterTab, setActiveCenterTab] = useState<"sales" | "purchases">("sales");

  // Invoice / Sales states
  const [invoiceList, setInvoiceList] = useState<{ no_sj_inv: string; tgl: string; customer: string }[]>([]);
  const [selectedInvoiceNo, setSelectedInvoiceNo] = useState("");
  const [matchingInvoiceItems, setMatchingInvoiceItems] = useState<Sale[]>([]);

  // Purchase Order states
  const [poList, setPoList] = useState<{ no_po: string; tab: "pt" | "non-pt"; vendor: string; tgl: string }[]>([]);
  const [selectedPoNo, setSelectedPoNo] = useState("");
  const [selectedPoTab, setSelectedPoTab] = useState<"pt" | "non-pt">("pt");
  const [matchingPoItems, setMatchingPoItems] = useState<Purchase[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Selected Years states
  const [selectedSalesYear, setSelectedSalesYear] = useState<string>("");
  const [selectedPoYear, setSelectedPoYear] = useState<string>("");

  // Vehicle Selection & Customization
  const [vehicles, setVehicles] = useState<{ plate: string; label: string }[]>(DEFAULT_VEHICLES);
  const [selectedVehicle, setSelectedVehicle] = useState(DEFAULT_VEHICLES[0].plate);
  const [customPlate, setCustomPlate] = useState("");
  const [customLabel, setCustomLabel] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);

  // Tab change handler
  const handleTabChange = (tab: "sales" | "purchases") => {
    setActiveCenterTab(tab);
    setSearchQuery("");
    setError(null);
    setSelectedInvoiceNo("");
    setMatchingInvoiceItems([]);
    setSelectedPoNo("");
    setMatchingPoItems([]);
  };

  // Load Sales Invoice list
  useEffect(() => {
    const loadInvoiceNumbers = async () => {
      if (activeCenterTab !== "sales") return;
      setLoading(true);
      setError(null);
      try {
        let allSales: Sale[] = [];
        if (isMockMode) {
          allSales = useAppStore.getState().sales;
          if (isAdmin) {
            allSales = allSales.filter((s) => s.tgl && s.tgl.substring(0, 4) === currentYear);
          }
        } else {
          allSales = await api.sales.list(undefined, undefined, isAdmin ? currentYear : undefined);
        }
        
        // Group by no_sj_inv and get latest date + customer
        const invoiceMap = new Map<string, { tgl: string; customer: string }>();
        allSales.forEach((s) => {
          if (s.no_sj_inv) {
            const existing = invoiceMap.get(s.no_sj_inv);
            if (!existing || s.tgl > existing.tgl) {
              invoiceMap.set(s.no_sj_inv, { tgl: s.tgl, customer: s.customer || "" });
            }
          }
        });
        setInvoiceList(
          Array.from(invoiceMap.entries()).map(([no, val]) => ({
            no_sj_inv: no,
            tgl: val.tgl,
            customer: val.customer,
          }))
        );
      } catch (err: any) {
        setError(err.message || "Failed to load invoice list from database.");
      } finally {
        setLoading(false);
      }
    };
    loadInvoiceNumbers();
  }, [isMockMode, sales, activeCenterTab, role]);

  // Load Purchase Orders list
  useEffect(() => {
    const loadPoNumbers = async () => {
      if (activeCenterTab !== "purchases" || role !== "master") return;
      setLoading(true);
      setError(null);
      try {
        let ptList: Purchase[] = [];
        let nonPtList: Purchase[] = [];
        if (isMockMode) {
          ptList = useAppStore.getState().purchasesPT;
          nonPtList = useAppStore.getState().purchasesNonPT;
        } else {
          const [pt, nonPt] = await Promise.all([
            api.purchases.listPT(),
            api.purchases.listNonPT(),
          ]);
          ptList = pt;
          nonPtList = nonPt;
        }

        // Group by no_po to gather metadata
        const poMap = new Map<string, { no_po: string; tab: "pt" | "non-pt"; vendor: string; tgl: string }>();

        ptList.forEach((p) => {
          if (p.no_po && !poMap.has(p.no_po)) {
            poMap.set(p.no_po, {
              no_po: p.no_po,
              tab: "pt",
              vendor: p.vendor || "",
              tgl: p.tgl_po || p.tgl_terima_barang || "",
            });
          }
        });

        nonPtList.forEach((p) => {
          if (p.no_po && !poMap.has(p.no_po)) {
            poMap.set(p.no_po, {
              no_po: p.no_po,
              tab: "non-pt",
              vendor: p.vendor || "",
              tgl: p.tgl_po || p.tgl_terima_barang || "",
            });
          }
        });

        setPoList(Array.from(poMap.values()));
      } catch (err: any) {
        setError(err.message || "Failed to load purchase orders from database.");
      } finally {
        setLoading(false);
      }
    };
    loadPoNumbers();
  }, [isMockMode, role, purchasesPT, purchasesNonPT, activeCenterTab]);

  // Available Years memos
  const salesYears = useMemo(() => {
    if (isAdmin) {
      return [currentYear];
    }
    const years = invoiceList
      .map((inv) => (inv.tgl ? inv.tgl.substring(0, 4) : ""))
      .filter(Boolean);
    const unique = Array.from(new Set(years)).sort().reverse();
    return unique;
  }, [invoiceList, isAdmin, currentYear]);

  const poYears = useMemo(() => {
    const years = poList
      .map((po) => (po.tgl ? po.tgl.substring(0, 4) : ""))
      .filter(Boolean);
    const unique = Array.from(new Set(years)).sort().reverse();
    return unique;
  }, [poList]);

  // Auto-select latest year
  useEffect(() => {
    if (isAdmin) {
      if (selectedSalesYear !== currentYear) {
        setSelectedSalesYear(currentYear);
      }
      return;
    }
    if (salesYears.length > 0 && !selectedSalesYear) {
      setSelectedSalesYear(salesYears[0]);
    }
  }, [salesYears, selectedSalesYear, isAdmin, currentYear]);

  useEffect(() => {
    if (poYears.length > 0 && !selectedPoYear) {
      setSelectedPoYear(poYears[0]);
    }
  }, [poYears, selectedPoYear]);

  // Filtered lists for the selected year
  const invoicesForYear = useMemo(() => {
    return invoiceList
      .filter((inv) => inv.tgl && inv.tgl.substring(0, 4) === selectedSalesYear)
      .sort((a, b) => b.tgl.localeCompare(a.tgl) || b.no_sj_inv.localeCompare(a.no_sj_inv));
  }, [invoiceList, selectedSalesYear]);

  const posForYear = useMemo(() => {
    return poList
      .filter((po) => po.tgl && po.tgl.substring(0, 4) === selectedPoYear)
      .sort((a, b) => b.tgl.localeCompare(a.tgl) || b.no_po.localeCompare(a.no_po));
  }, [poList, selectedPoYear]);

  // Auto-select latest invoice/PO when the year or list changes
  useEffect(() => {
    if (invoicesForYear.length > 0) {
      if (!selectedInvoiceNo || !invoicesForYear.some((item) => item.no_sj_inv === selectedInvoiceNo)) {
        handleSelectInvoice(invoicesForYear[0].no_sj_inv);
      }
    } else {
      setSelectedInvoiceNo("");
      setMatchingInvoiceItems([]);
    }
  }, [selectedSalesYear, invoicesForYear]);

  useEffect(() => {
    if (posForYear.length > 0) {
      if (!selectedPoNo || !posForYear.some((p) => p.no_po === selectedPoNo)) {
        handleSelectPo(posForYear[0].no_po, posForYear[0].tab);
      }
    } else {
      setSelectedPoNo("");
      setMatchingPoItems([]);
    }
  }, [selectedPoYear, posForYear]);

  // Load vehicles from localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sj_vehicles");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setVehicles(parsed);
            setSelectedVehicle(parsed[0].plate);
          }
        } catch (e) {
          console.error(e);
        }
      }
    }
  }, []);

  const handleVehicleChange = (value: string) => {
    if (value === "__new__") {
      setShowCustomInput(true);
      setCustomPlate("");
      setCustomLabel("");
    } else {
      setSelectedVehicle(value);
      setShowCustomInput(false);
    }
  };

  const handleAddCustomVehicle = () => {
    const plateUpper = customPlate.trim().toUpperCase();
    const labelTrimmed = customLabel.trim();
    if (!plateUpper) return;

    const fullLabel = labelTrimmed ? `${plateUpper} (${labelTrimmed})` : plateUpper;
    
    // Check if plate already exists in list
    const exists = vehicles.find((v) => v.plate === plateUpper);
    let updated = [...vehicles];
    
    if (!exists) {
      const newVehicle = { plate: plateUpper, label: fullLabel };
      updated = [...vehicles, newVehicle];
      setVehicles(updated);
    } else {
      updated = vehicles.map((v) => v.plate === plateUpper ? { ...v, label: fullLabel } : v);
      setVehicles(updated);
    }
    
    if (typeof window !== "undefined") {
      localStorage.setItem("sj_vehicles", JSON.stringify(updated));
    }
    setSelectedVehicle(plateUpper);
    setShowCustomInput(false);
    setCustomPlate("");
    setCustomLabel("");
  };

  // Select Invoice handler
  const handleSelectInvoice = async (invoiceNo: string) => {
    setSelectedInvoiceNo(invoiceNo);
    setSearchQuery(invoiceNo);
    setError(null);
    if (!invoiceNo) {
      setMatchingInvoiceItems([]);
      return;
    }

    setLoading(true);
    try {
      let matching: Sale[] = [];
      if (isMockMode) {
        const list = useAppStore.getState().sales;
        matching = list.filter((s) => s.no_sj_inv === invoiceNo);
      } else {
        const list = await api.sales.list();
        matching = list.filter((s: Sale) => s.no_sj_inv === invoiceNo);
      }
      setMatchingInvoiceItems(matching);
    } catch (err: any) {
      setError(err.message || "Failed to load invoice details.");
      setMatchingInvoiceItems([]);
    } finally {
      setLoading(false);
    }
  };

  // Select PO handler
  const handleSelectPo = async (poNo: string, tab: "pt" | "non-pt") => {
    setSelectedPoNo(poNo);
    setSelectedPoTab(tab);
    setSearchQuery(poNo);
    setError(null);
    if (!poNo) {
      setMatchingPoItems([]);
      return;
    }

    setLoading(true);
    try {
      let matching: Purchase[] = [];
      if (isMockMode) {
        const list = tab === "pt"
          ? useAppStore.getState().purchasesPT
          : useAppStore.getState().purchasesNonPT;
        matching = list.filter((p) => p.no_po === poNo);
      } else {
        const list = tab === "pt"
          ? await api.purchases.listPT()
          : await api.purchases.listNonPT();
        matching = list.filter((p: Purchase) => p.no_po === poNo);
      }
      setMatchingPoItems(matching);
    } catch (err: any) {
      setError(err.message || "Failed to load purchase order details.");
      setMatchingPoItems([]);
    } finally {
      setLoading(false);
    }
  };

  // Filters within the selected year
  const filteredInvoiceNumbers = useMemo(() => {
    return invoicesForYear.filter((item) =>
      (item.no_sj_inv || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.customer || "").toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [invoicesForYear, searchQuery]);

  const filteredPoNumbers = useMemo(() => {
    return posForYear.filter((item) =>
      (item.no_po || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.vendor || "").toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [posForYear, searchQuery]);

  // Sales Totals
  const firstInvoiceItem = matchingInvoiceItems[0];
  const invoiceGrandTotal = matchingInvoiceItems.reduce((acc, curr) => acc + (curr.total_include || 0), 0);

  // PO Totals
  const firstPoItem = matchingPoItems[0];
  const poTotalCost = matchingPoItems.reduce((acc, curr) => acc + (curr.total || 0), 0);
  const poTotalDPP = matchingPoItems.reduce((acc, curr) => acc + ((curr.qty_kg || 0) * (curr.dpp || 0)), 0);
  const poTotalPPN = Math.max(0, poTotalCost - poTotalDPP);
  const poHasPPN = poTotalPPN > 0 && selectedPoTab === "pt";

  const formatRupiah = (num: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(num);
  };

  const handlePrintFaktur = () => {
    if (!selectedInvoiceNo) return;
    window.open(`/sales/print/faktur?invoiceNo=${encodeURIComponent(selectedInvoiceNo)}`, "_blank");
  };

  const handlePrintSjTt = () => {
    if (!selectedInvoiceNo) return;
    window.open(`/sales/print/sj-tt?invoiceNo=${encodeURIComponent(selectedInvoiceNo)}&vehicle=${encodeURIComponent(selectedVehicle)}`, "_blank");
  };

  const handlePrintPo = () => {
    if (!selectedPoNo) return;
    window.open(`/purchases/print?poNo=${encodeURIComponent(selectedPoNo)}&tab=${selectedPoTab}`, "_blank");
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto font-sans">
      <PageHeader
        bordered
        title={t.invoicing.title}
        subtitle={t.invoicing.subtitle}
      />

      {/* Tab Switcher (Only visible for Master account holders since PO is master-only) */}
      {role === "master" && (
        <Tabs value={activeCenterTab} onValueChange={(val) => handleTabChange(val as "sales" | "purchases")}>
          <TabsList>
            <TabsTrigger value="sales">{t.invoicing.salesTab}</TabsTrigger>
            <TabsTrigger value="purchases">{t.invoicing.purchasesTab}</TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      <FeedbackAlerts error={error} />

      {/* Main Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Selector Column */}
        <Card className="h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold">
              {activeCenterTab === "sales" ? t.invoicing.selectSalesInvoice : t.invoicing.selectPurchaseOrder}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Year Selector Pills */}
            <div className="space-y-1.5 pb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                {t.common.filter} Year:
              </span>
              <div className="flex flex-wrap gap-1">
                {(activeCenterTab === "sales" ? salesYears : poYears).map((yr) => {
                  const isSelected = (activeCenterTab === "sales" ? selectedSalesYear : selectedPoYear) === yr;
                  return (
                    <Button
                      key={yr}
                      size="sm"
                      variant={isSelected ? "default" : "outline"}
                      onClick={() => {
                        if (activeCenterTab === "sales") {
                          setSelectedSalesYear(yr);
                        } else {
                          setSelectedPoYear(yr);
                        }
                      }}
                      className="h-7 px-2.5 text-xs font-semibold"
                    >
                      {yr}
                    </Button>
                  );
                })}
                {(activeCenterTab === "sales" ? salesYears : poYears).length === 0 && (
                  <span className="text-[10px] text-muted-foreground italic">No years available</span>
                )}
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="text"
                placeholder={activeCenterTab === "sales" ? t.invoicing.searchSalesPlaceholder : t.invoicing.searchPurchasesPlaceholder}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeCenterTab === "sales") {
                    if (selectedInvoiceNo && selectedInvoiceNo !== e.target.value) {
                      setSelectedInvoiceNo("");
                      setMatchingInvoiceItems([]);
                    }
                  } else {
                    if (selectedPoNo && selectedPoNo !== e.target.value) {
                      setSelectedPoNo("");
                      setMatchingPoItems([]);
                    }
                  }
                }}
                className="pl-9 text-xs"
              />
            </div>

          {/* Matches List */}
          <div className="border border-border rounded-xl max-h-[300px] overflow-y-auto divide-y divide-border bg-card/40">
            {activeCenterTab === "sales" ? (
              <>
                {filteredInvoiceNumbers.map((item) => (
                  <Button
                    key={item.no_sj_inv}
                    type="button"
                    variant="ghost"
                    onClick={() => handleSelectInvoice(item.no_sj_inv)}
                    className={`w-full h-auto justify-start text-left px-4 py-3 rounded-none flex-col items-start ${
                      selectedInvoiceNo === item.no_sj_inv ? "bg-primary/10 text-primary border-r-2 border-primary" : "text-foreground"
                    }`}
                  >
                    <div className="text-xs font-bold font-mono">{item.no_sj_inv}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 font-medium truncate w-full">{item.customer}</div>
                  </Button>
                ))}
                {filteredInvoiceNumbers.length === 0 && (
                  <div className="p-4 text-center text-muted-foreground text-[10px]">
                    {t.common.noMatchingRecords}
                  </div>
                )}
              </>
            ) : (
              <>
                {filteredPoNumbers.map((item) => (
                  <Button
                    key={item.no_po}
                    type="button"
                    variant="ghost"
                    onClick={() => handleSelectPo(item.no_po, item.tab)}
                    className={`w-full h-auto justify-start text-left px-4 py-3 rounded-none flex-col items-start ${
                      selectedPoNo === item.no_po ? "bg-primary/10 text-primary border-r-2 border-primary" : "text-foreground"
                    }`}
                  >
                    <div className="text-xs font-bold font-mono">{item.no_po}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 font-medium truncate w-full">{item.vendor}</div>
                  </Button>
                ))}
                {filteredPoNumbers.length === 0 && (
                  <div className="p-4 text-center text-muted-foreground text-[10px]">
                    {t.common.noMatchingRecords}
                  </div>
                )}
              </>
            )}
          </div>
          </CardContent>
        </Card>

        {/* Action Panel and Document Preview */}
        <div className="md:col-span-2 space-y-6">
          {activeCenterTab === "sales" ? (
            selectedInvoiceNo ? (
              <div className="space-y-6">
                {/* Document Actions Card */}
                <div className="border border-border-custom bg-card-bg p-6 rounded-2xl shadow-sm space-y-4">
                  <h3 className="font-bold text-sm text-foreground">{t.invoicing.actions}</h3>
                  
                  {/* Vehicle selection dropdown */}
                  <div className="space-y-2 border-b border-border/50 pb-4">
                    <Label className="block text-[11px] font-bold text-muted-foreground">
                      {t.invoicing.selectVehicle}
                    </Label>
                    <div className="flex flex-col gap-2.5">
                      <SimpleSelect
                        value={showCustomInput ? "__new__" : selectedVehicle}
                        onValueChange={handleVehicleChange}
                        className="text-xs"
                        options={[
                          ...vehicles.map((v) => ({ value: v.plate, label: v.label })),
                          { value: "__new__", label: `+ ${t.invoicing.addCustomVehicle}...` },
                        ]}
                      />
                      
                      {showCustomInput && (
                        <div className="p-3 border border-border-custom/80 rounded-xl bg-slate-50/55 dark:bg-zinc-900/55 space-y-3">
                          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{t.invoicing.addCustomVehicle}</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <Input
                              type="text"
                              placeholder={`${t.invoicing.vehiclePlate} (e.g. B 1234 XYZ)`}
                              value={customPlate}
                              onChange={(e) => setCustomPlate(e.target.value)}
                              className="h-8 text-xs uppercase font-mono"
                            />
                            <Input
                              type="text"
                              placeholder={`${t.invoicing.vehicleLabel} (e.g. Avanza)`}
                              value={customLabel}
                              onChange={(e) => setCustomLabel(e.target.value)}
                              className="h-8 text-xs"
                            />
                          </div>
                          <div className="flex justify-end gap-2 pt-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setShowCustomInput(false);
                                setSelectedVehicle(vehicles[0]?.plate || DEFAULT_VEHICLES[0].plate);
                              }}
                              className="h-7 text-xs"
                            >
                              {t.common.cancel}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={handleAddCustomVehicle}
                              className="h-7 text-xs"
                            >
                              {t.common.save}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handlePrintFaktur}
                      className="p-5 rounded-2xl text-left group flex flex-col items-start justify-between h-32 shadow-sm"
                    >
                      <div className="w-9 h-9 border border-border rounded-xl bg-muted/40 flex items-center justify-center text-foreground group-hover:scale-105 transition-transform">
                        <Printer className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-foreground">{t.invoicing.printFaktur}</h4>
                        <p className="text-[10px] text-muted-foreground mt-0.5 font-medium">{t.sales.printFaktur}</p>
                      </div>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={handlePrintSjTt}
                      className="p-5 rounded-2xl text-left group flex flex-col items-start justify-between h-32 shadow-sm"
                    >
                      <div className="w-9 h-9 border border-border rounded-xl bg-muted/40 flex items-center justify-center text-blue-500 group-hover:scale-105 transition-transform">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-foreground">{t.invoicing.printSuratJalan}</h4>
                        <p className="text-[10px] text-muted-foreground mt-0.5 font-medium font-sans">{t.sales.printSJ}</p>
                      </div>
                    </Button>
                  </div>
                </div>

                {/* Data Details Preview */}
                <div className="border border-border-custom bg-card-bg p-6 rounded-2xl shadow-sm space-y-4">
                  <div className="flex items-center gap-2 border-b border-border-custom pb-3">
                    <ClipboardList className="w-4.5 h-4.5 text-slate-450" />
                    <h3 className="font-bold text-sm text-foreground">{t.invoicing.previewDocument}</h3>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="text-slate-450 font-semibold">{t.invoicing.customer}:</p>
                      <p className="font-bold text-foreground mt-0.5">{firstInvoiceItem?.customer}</p>
                      <p className="text-[10px] text-slate-400 font-mono">ID: {firstInvoiceItem?.id}</p>
                    </div>
                    <div>
                      <p className="text-slate-450 font-semibold">{t.invoicing.invoiceDate}:</p>
                      <p className="font-bold text-foreground mt-0.5">{firstInvoiceItem?.tgl}</p>
                      <p className="text-[10px] text-slate-400">{t.sales.dueDate}: {firstInvoiceItem?.jatuh_tempo}</p>
                    </div>
                  </div>

                  {/* Items list */}
                  <div className="border border-border rounded-xl overflow-hidden mt-4">
                    <Table className="text-xs">
                      <TableHeader>
                        <TableRow className="text-muted-foreground uppercase tracking-wider font-semibold bg-muted/40 hover:bg-muted/40">
                          <TableHead className="h-9 px-3">{t.products.productCode}</TableHead>
                          <TableHead className="h-9 px-3">{t.products.productName}</TableHead>
                          <TableHead className="h-9 px-3 text-right">{t.sales.qtyKg}</TableHead>
                          <TableHead className="h-9 px-3 text-right">{t.sales.priceExc}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="text-foreground font-medium">
                        {matchingInvoiceItems.map((item, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="py-2.5 px-3 font-mono text-muted-foreground">{item.kode_barang}</TableCell>
                            <TableCell className="py-2.5 px-3 font-semibold">{item.barang}</TableCell>
                            <TableCell className="py-2.5 px-3 text-right font-mono">{item.qty_kg?.toLocaleString("id-ID")} kg</TableCell>
                            <TableCell className="py-2.5 px-3 text-right font-mono">{formatCurrency(item.harga_exc || 0)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="pt-3 border-t border-border-custom flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-400">{t.sales.totalInc}:</span>
                    <span className="text-foreground text-sm font-black">{formatCurrency(invoiceGrandTotal)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="border border-dashed border-border-custom p-12 rounded-2xl flex flex-col items-center justify-center text-center min-h-[300px] text-slate-450 bg-card-bg/20">
                <FileText className="w-10 h-10 mb-4 text-slate-350" />
                <p className="text-xs font-bold text-foreground">{t.invoicing.noItemsSelected}</p>
              </div>
            )
          ) : (
            selectedPoNo ? (
              <div className="space-y-6">
                {/* PO Document Actions Card */}
                <div className="border border-border-custom bg-card-bg p-6 rounded-2xl shadow-sm space-y-4">
                  <h3 className="font-bold text-sm text-foreground">{t.invoicing.actions}</h3>
                  <div className="grid grid-cols-1 gap-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handlePrintPo}
                      className="p-5 rounded-2xl text-left group flex flex-col items-start justify-between h-32 shadow-sm"
                    >
                      <div className="w-9 h-9 border border-border rounded-xl bg-muted/40 flex items-center justify-center text-foreground group-hover:scale-105 transition-transform">
                        <Printer className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-foreground">{t.invoicing.printPurchaseOrder}</h4>
                        <p className="text-[10px] text-muted-foreground mt-0.5 font-medium">{t.purchases.title}</p>
                      </div>
                    </Button>
                  </div>
                </div>

                {/* PO Data Details Preview */}
                <div className="border border-border-custom bg-card-bg p-6 rounded-2xl shadow-sm space-y-4">
                  <div className="flex items-center gap-2 border-b border-border-custom pb-3">
                    <ClipboardList className="w-4.5 h-4.5 text-slate-450" />
                    <h3 className="font-bold text-sm text-foreground">{t.invoicing.previewDocument}</h3>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="text-slate-450 font-semibold">{t.invoicing.vendor}:</p>
                      <p className="font-bold text-foreground mt-0.5">{firstPoItem?.vendor}</p>
                      <p className="text-[10px] text-slate-400">{selectedPoTab === "pt" ? t.purchases.ptTab : t.purchases.nonPtTab}</p>
                    </div>
                    <div>
                      <p className="text-slate-450 font-semibold">{t.invoicing.poDate}:</p>
                      <p className="font-bold text-foreground mt-0.5">{firstPoItem?.tgl_po}</p>
                      <p className="text-[10px] text-slate-400">{t.purchases.receiveDate}: {firstPoItem?.tgl_terima_barang || "-"}</p>
                    </div>
                  </div>

                  {/* Items list */}
                  <div className="border border-border rounded-xl overflow-hidden mt-4">
                    <Table className="text-xs">
                      <TableHeader>
                        <TableRow className="text-muted-foreground uppercase tracking-wider font-semibold bg-muted/40 hover:bg-muted/40">
                          <TableHead className="h-9 px-3">{t.products.productCode}</TableHead>
                          <TableHead className="h-9 px-3">{t.products.productName}</TableHead>
                          <TableHead className="h-9 px-3 text-right">{t.purchases.qtyKg}</TableHead>
                          <TableHead className="h-9 px-3 text-right">{t.purchases.unitPrice}</TableHead>
                          <TableHead className="h-9 px-3 text-right">{t.purchases.totalAmount}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="text-foreground font-medium">
                        {matchingPoItems.map((item, idx) => {
                          const unitPrice = selectedPoTab === "pt" ? (item.dpp || 0) : (item.harga || 0);
                          const rowTotal = (item.qty_kg || 0) * unitPrice;
                          return (
                            <TableRow key={idx}>
                              <TableCell className="py-2.5 px-3 font-mono text-muted-foreground">{item.kode_barang}</TableCell>
                              <TableCell className="py-2.5 px-3 font-semibold">{item.barang}</TableCell>
                              <TableCell className="py-2.5 px-3 text-right font-mono">{item.qty_kg?.toLocaleString("id-ID")} kg</TableCell>
                              <TableCell className="py-2.5 px-3 text-right font-mono">{formatCurrency(unitPrice)}</TableCell>
                              <TableCell className="py-2.5 px-3 text-right font-mono">{formatCurrency(rowTotal)}</TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Calculations breakdown block */}
                  <div className="pt-3 border-t border-border-custom text-xs space-y-1.5">
                    {poHasPPN ? (
                      <>
                        <div className="flex items-center justify-between text-slate-450">
                          <span>Subtotal ({t.purchases.dpp}):</span>
                          <span className="font-semibold text-foreground font-mono">{formatCurrency(poTotalDPP)}</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-450">
                          <span>{t.sales.ppn} (11%):</span>
                          <span className="font-semibold text-foreground font-mono">{formatCurrency(poTotalPPN)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs font-bold pt-1.5 border-t border-border-custom/50">
                          <span className="text-slate-400">{t.sales.totalInc}:</span>
                          <span className="text-foreground text-sm font-black font-mono">{formatCurrency(poTotalCost)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-400">{t.purchases.totalAmount}:</span>
                        <span className="text-foreground text-sm font-black font-mono">{formatCurrency(poTotalCost)}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="border border-dashed border-border-custom p-12 rounded-2xl flex flex-col items-center justify-center text-center min-h-[300px] text-slate-450 bg-card-bg/20">
                <FileText className="w-10 h-10 mb-4 text-slate-350" />
                <p className="text-xs font-bold text-foreground">{t.invoicing.noItemsSelected}</p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
