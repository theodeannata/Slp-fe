"use client";

import { useEffect, useState } from "react";
import { useAppStore, GoodsReceiveNote, Purchase } from "@/lib/store";
import { api } from "@/lib/api";
import { Table } from "@/components/Table";
import { Modal } from "@/components/Modal";
import { useTranslation } from "@/lib/i18n";
import { useForm } from "react-hook-form";
import {
  Plus,
  AlertCircle,
  Package,
  Calendar,
  Filter
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ConfirmDialog,
  FeedbackAlerts,
  FormFooter,
  PageHeader,
  RowActions,
  SimpleSelect,
} from "@/components/shared";

interface GRNFormInput {
  po_type: "pt" | "non-pt";
  parent_id: string; // pembelian_id or beli_non_pt_id
  tgl_terima: string;
  qty_terima_kg: number;
  note: string;
}

export default function GoodsReceiveNotesPage() {
  const { t } = useTranslation();
  const {
    goodsReceiveNotes,
    setGoodsReceiveNotes,
    purchasesPT,
    purchasesNonPT,
    setPurchasesPT,
    setPurchasesNonPT,
    role,
    isMockMode,
  } = useAppStore();

  const currentYear = String(new Date().getFullYear());
  const isAdmin = role === "admin";
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<string>(isAdmin ? currentYear : "2024");

  useEffect(() => {
    if (isAdmin && selectedYear !== currentYear) {
      setSelectedYear(currentYear);
    }
  }, [isAdmin, currentYear, selectedYear]);

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedGrn, setSelectedGrn] = useState<GoodsReceiveNote | null>(null);
  const [deleteGrn, setDeleteGrn] = useState<GoodsReceiveNote | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Fetching POs for dropdown selection
  const [poListPT, setPoListPT] = useState<Purchase[]>([]);
  const [poListNonPT, setPoListNonPT] = useState<Purchase[]>([]);

  // Form setup
  const { register, handleSubmit, reset, watch, setValue } = useForm<GRNFormInput>({
    defaultValues: {
      po_type: "pt",
      parent_id: "",
      tgl_terima: new Date().toISOString().split("T")[0],
      qty_terima_kg: 0,
      note: "",
    }
  });

  const watchedPoType = watch("po_type");
  const watchedParentId = watch("parent_id");

  const effectiveYear = isAdmin ? currentYear : selectedYear;

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (isMockMode) {
        // Mock store handles caching
      } else {
        const grns = await api.goodsReceiveNotes.list();
        setGoodsReceiveNotes(grns);

        const pts = await api.purchases.listPT(effectiveYear);
        setPurchasesPT(pts);
        setPoListPT(pts);

        const nonPts = await api.purchases.listNonPT(effectiveYear);
        setPurchasesNonPT(nonPts);
        setPoListNonPT(nonPts);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load Goods Receive Notes.");
    } finally {
      setIsLoading(false);
    }
  };

  // Load data once on mount or when mode/year switches
  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMockMode, effectiveYear, role]);

  // Sync mock data to dropdown states only in mock mode
  useEffect(() => {
    if (isMockMode) {
      let pts = purchasesPT;
      let nonPts = purchasesNonPT;
      if (effectiveYear) {
        pts = purchasesPT.filter((p) => p.tgl_po && p.tgl_po.substring(0, 4) === effectiveYear);
        nonPts = purchasesNonPT.filter((p) => p.tgl_po && p.tgl_po.substring(0, 4) === effectiveYear);
      }
      setPoListPT(pts);
      setPoListNonPT(nonPts);
    }
  }, [isMockMode, purchasesPT, purchasesNonPT, effectiveYear]);

  const openAddModal = () => {
    setSelectedGrn(null);
    reset({
      po_type: "pt",
      parent_id: "",
      tgl_terima: new Date().toISOString().split("T")[0],
      qty_terima_kg: 0,
      note: "",
    });
    setModalOpen(true);
  };

  const openEditModal = (grn: GoodsReceiveNote) => {
    setSelectedGrn(grn);
    const poType = grn.pembelian_id ? "pt" : "non-pt";
    const parentId = grn.pembelian_id || grn.beli_non_pt_id || "";
    reset({
      po_type: poType,
      parent_id: parentId,
      tgl_terima: grn.tgl_terima,
      qty_terima_kg: grn.qty_terima_kg,
      note: grn.note || "",
    });
    setModalOpen(true);
  };

  const confirmDeleteGrn = async () => {
    if (!deleteGrn) return;
    setError(null);
    setSuccess(null);
    setIsLoading(true);
    try {
      if (role === "admin") {
        throw new Error("Access Denied: Only Master / DB Admin accounts can delete Goods Receive Notes.");
      }
      if (isMockMode) {
        useAppStore.getState().deleteGoodsReceiveNote(deleteGrn.id);
      } else {
        await api.goodsReceiveNotes.delete(deleteGrn.id);
      }
      setSuccess("Goods Receive Note deleted successfully.");
      setDeleteGrn(null);
      loadData();
    } catch (err: any) {
      setError(err.message || "Delete failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const onSubmit = async (formData: GRNFormInput) => {
    if (!formData.parent_id) {
      setError("Please select a valid Purchase Order.");
      return;
    }
    if (Number(formData.qty_terima_kg) <= 0) {
      setError("Quantity received must be greater than 0.");
      return;
    }

    setActionLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const payload = {
        pembelian_id: formData.po_type === "pt" ? formData.parent_id : null,
        beli_non_pt_id: formData.po_type === "non-pt" ? formData.parent_id : null,
        tgl_terima: formData.tgl_terima,
        qty_terima_kg: Number(formData.qty_terima_kg),
        note: formData.note || null,
      };

      if (selectedGrn) {
        // Edit mode
        if (isMockMode) {
          useAppStore.getState().updateGoodsReceiveNote(selectedGrn.id, payload);
        } else {
          await api.goodsReceiveNotes.update(selectedGrn.id, payload);
        }
        setSuccess("Goods Receive Note updated successfully.");
      } else {
        // Create mode
        if (isMockMode) {
          useAppStore.getState().addGoodsReceiveNote({
            ...payload,
            id: `grn-new-${Date.now()}`,
            kode_barang: null,
            barang: null,
          } as any);
        } else {
          await api.goodsReceiveNotes.create(payload);
        }
        setSuccess("Goods Receive Note registered successfully.");
      }

      setModalOpen(false);
      loadData();
    } catch (err: any) {
      setError(err.message || "Failed to save Goods Receive Note.");
    } finally {
      setActionLoading(false);
    }
  };

  const availablePOs = watchedPoType === "pt" ? poListPT : poListNonPT;
  const sortedPOs = [...availablePOs].sort((a, b) => {
    const dateA = a.tgl_po || "";
    const dateB = b.tgl_po || "";
    return dateB.localeCompare(dateA);
  });

  const columns = [
    {
      header: t.goodsReceiveNotes.receiveDate,
      sortKey: "tgl_terima" as keyof GoodsReceiveNote,
      accessor: (item: GoodsReceiveNote) => (
        <div className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span>{item.tgl_terima}</span>
        </div>
      ),
    },
    {
      header: t.goodsReceiveNotes.linkedPO,
      sortKey: "pembelian_id" as keyof GoodsReceiveNote,
      accessor: (item: GoodsReceiveNote) => {
        const ref = item.pembelian_id || item.beli_non_pt_id || "-";
        const typeLabel = item.pembelian_id ? "PT" : "Non-PT";
        return (
          <div className="space-y-0.5">
            <span className="font-bold font-mono text-sm text-zinc-800 dark:text-zinc-100">{ref}</span>
            <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-400">
              Type: {typeLabel}
            </span>
          </div>
        );
      },
    },
    {
      header: `${t.products.productCode} & ${t.products.productName}`,
      sortKey: "barang" as keyof GoodsReceiveNote,
      accessor: (item: GoodsReceiveNote) => (
        <div className="space-y-0.5">
          <span className="font-semibold block text-slate-700 dark:text-slate-200">{item.barang || "Loading name..."}</span>
          <span className="text-[10px] font-mono text-slate-400">{item.kode_barang || "SKU..."}</span>
        </div>
      ),
    },
    {
      header: t.goodsReceiveNotes.qtyReceivedKg,
      sortKey: "qty_terima_kg" as keyof GoodsReceiveNote,
      accessor: (item: GoodsReceiveNote) => (
        <span className="font-extrabold text-sm text-foreground">
          {item.qty_terima_kg.toLocaleString("id-ID")} kg
        </span>
      ),
    },
    {
      header: t.goodsReceiveNotes.notes,
      sortKey: "note" as keyof GoodsReceiveNote,
      accessor: (item: GoodsReceiveNote) => (
        <p className="text-xs text-slate-555 dark:text-slate-400 italic max-w-xs truncate">
          {item.note || "-"}
        </p>
      ),
    },
  ];

  const filteredGrns = [...goodsReceiveNotes]
    .filter((grn) => !effectiveYear || (grn.tgl_terima && grn.tgl_terima.substring(0, 4) === effectiveYear))
    .sort((a, b) => {
      const dateA = a.tgl_terima || "";
      const dateB = b.tgl_terima || "";
      return dateB.localeCompare(dateA);
    });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <Package className="w-6 h-6 text-primary" />
            <span>{t.goodsReceiveNotes.title}</span>
          </span>
        }
        subtitle={t.goodsReceiveNotes.subtitle}
        actions={
          <Button onClick={openAddModal} className="gap-2">
            <Plus className="w-4 h-4" />
            <span>{t.goodsReceiveNotes.addNew}</span>
          </Button>
        }
      />

      {/* Filter by Year */}
      <div className="flex items-center gap-2">
        <Filter className="w-4 h-4 text-muted-foreground shrink-0" />
        <span className="text-xs text-muted-foreground font-medium">{t.common.filter} Year:</span>
        <div className="flex items-center gap-1.5">
          {(isAdmin ? [currentYear] : ["2022", "2023", "2024", "2025", "2026"]).map((yr) => (
            <Button
              key={yr}
              size="sm"
              variant={selectedYear === yr ? "default" : "outline"}
              onClick={() => setSelectedYear(yr)}
              className="h-7 px-3 text-xs"
            >
              {yr}
            </Button>
          ))}
        </div>
      </div>

      <FeedbackAlerts error={error} success={success} />

      {/* Main Datatable */}
      <Table
        columns={columns}
        data={filteredGrns}
        isLoading={isLoading}
        searchPlaceholder={t.goodsReceiveNotes.searchPlaceholder}
        searchFilter={(item: GoodsReceiveNote, query) =>
          (item.pembelian_id ? item.pembelian_id.toLowerCase().includes(query.toLowerCase()) : false) ||
          (item.beli_non_pt_id ? item.beli_non_pt_id.toLowerCase().includes(query.toLowerCase()) : false) ||
          (item.barang ? item.barang.toLowerCase().includes(query.toLowerCase()) : false) ||
          (item.kode_barang ? item.kode_barang.toLowerCase().includes(query.toLowerCase()) : false) ||
          (item.note ? item.note.toLowerCase().includes(query.toLowerCase()) : false)
        }
        actions={(item: GoodsReceiveNote) => (
          <RowActions
            onEdit={() => openEditModal(item)}
            onDelete={() => setDeleteGrn(item)}
            deleteDisabled={role === "admin"}
            editTitle="Edit Goods Receipt Record"
            deleteTitle={role === "admin" ? "Master / DB Admin Only feature" : "Delete Goods Receipt Record"}
          />
        )}
      />

      {/* Add / Edit GRN Form Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={selectedGrn ? "Edit Goods Receive Note" : "Register New Goods Receipt"}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 font-sans">
          {/* PO Type selection */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">PO Category</Label>
            <div className="grid grid-cols-2 gap-2">
              {([
                { value: "pt", label: "PT Purchases PO" },
                { value: "non-pt", label: "Non-PT Purchases PO" },
              ] as const).map((opt) => (
                <Button
                  key={opt.value}
                  type="button"
                  size="sm"
                  disabled={!!selectedGrn}
                  variant={watchedPoType === opt.value ? "default" : "outline"}
                  onClick={() => setValue("po_type", opt.value)}
                  className="text-xs font-semibold"
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>

          {/* Reference PO Item selection */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">Referenced PO Line Item</Label>
            {selectedGrn ? (
              <Input
                type="text"
                disabled
                className="bg-muted font-mono text-xs font-semibold"
                value={`${selectedGrn.pembelian_id || selectedGrn.beli_non_pt_id} - ${selectedGrn.kode_barang} (${selectedGrn.barang})`}
              />
            ) : (
              <SimpleSelect
                value={watchedParentId || ""}
                onValueChange={(val) => setValue("parent_id", val)}
                placeholder="-- Select PO Line Item --"
                className="text-xs font-semibold"
                options={[
                  { value: "", label: "-- Select PO Line Item --", disabled: true },
                  ...sortedPOs.map((po) => ({
                    value: po.kode_unik,
                    label: `${po.no_po} (Urut ${po.no_urut}) — ${po.kode_barang} (${po.barang})`,
                  })),
                ]}
              />
            )}
            {!selectedGrn && sortedPOs.length === 0 && (
              <p className="text-[10px] text-destructive font-medium leading-tight flex items-center gap-1 mt-1">
                <AlertCircle className="w-3 h-3" />
                <span>No purchase records found in database to log receipts against.</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Received Date */}
            <div className="space-y-1.5">
              <Label htmlFor="tgl_terima">Date Received</Label>
              <Input
                id="tgl_terima"
                type="date"
                required
                min={isAdmin ? `${currentYear}-01-01` : undefined}
                max={isAdmin ? `${currentYear}-12-31` : undefined}
                {...register("tgl_terima", { required: true })}
              />
            </div>

            {/* Received Qty */}
            <div className="space-y-1.5">
              <Label htmlFor="qty_terima_kg">Qty Received (kg)</Label>
              <Input
                id="qty_terima_kg"
                type="number"
                step="0.01"
                required
                placeholder="e.g. 500"
                {...register("qty_terima_kg", { required: true, valueAsNumber: true })}
              />
            </div>
          </div>

          {/* Memo Remarks */}
          <div className="space-y-1.5">
            <Label htmlFor="note">Delivery Notes (Memo)</Label>
            <Textarea
              id="note"
              {...register("note")}
              rows={2}
              placeholder="e.g. Received partial delivery of 20 bags, good condition..."
              className="text-xs"
            />
          </div>

          <FormFooter
            onCancel={() => setModalOpen(false)}
            submitLabel={selectedGrn ? "Update Receipt" : "Create Receipt"}
            loading={actionLoading}
            disabled={!selectedGrn && sortedPOs.length === 0}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteGrn}
        onOpenChange={(open) => !open && setDeleteGrn(null)}
        title={t.common.confirmDeleteTitle}
        description={`Are you sure you want to delete this receipt record of ${deleteGrn?.qty_terima_kg} kg? ${t.common.cannotUndo}`}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        onConfirm={confirmDeleteGrn}
        loading={isLoading}
      />
    </div>
  );
}
