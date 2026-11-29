"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  Edit2,
  Loader2,
  Trash2,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  actions,
  bordered = false,
}: {
  title: React.ReactNode;
  subtitle?: string;
  actions?: React.ReactNode;
  bordered?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-4",
        bordered && "border-b border-border pb-4"
      )}
    >
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

export function FeedbackAlerts({
  error,
  success,
}: {
  error?: string | null;
  success?: string | null;
}) {
  if (!error && !success) return null;
  return (
    <>
      {error && (
        <Alert variant="destructive" className="py-2.5">
          <AlertCircle className="w-4 h-4" />
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert className="py-2.5 border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          <AlertDescription className="text-xs">{success}</AlertDescription>
        </Alert>
      )}
    </>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  details,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  onConfirm,
  loading = false,
  destructive = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  details?: { label: string; value: React.ReactNode }[];
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  loading?: boolean;
  destructive?: boolean;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-xs leading-relaxed">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {details && details.length > 0 && (
          <div className="border border-border rounded-xl p-3.5 bg-muted/20 space-y-1.5 text-xs">
            {details.map((d, i) => (
              <div key={i} className="grid grid-cols-[100px_1fr] gap-2">
                <span className="text-muted-foreground font-semibold">
                  {d.label}:
                </span>
                <span className="text-foreground truncate">{d.value}</span>
              </div>
            ))}
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            onClick={onConfirm}
            disabled={loading}
            className="gap-1.5"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{confirmLabel}</span>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function FormFooter({
  onCancel,
  submitLabel,
  cancelLabel = "Cancel",
  loading = false,
  disabled = false,
  submitVariant = "default",
}: {
  onCancel: () => void;
  submitLabel: string;
  cancelLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  submitVariant?: "default" | "destructive";
}) {
  return (
    <div className="pt-4 flex items-center justify-end gap-2 border-t border-border">
      <Button type="button" variant="outline" onClick={onCancel}>
        {cancelLabel}
      </Button>
      <Button
        type="submit"
        variant={submitVariant}
        disabled={loading || disabled}
        className="gap-1.5"
      >
        {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>{submitLabel}</span>
      </Button>
    </div>
  );
}

export function RowActions({
  onEdit,
  onDelete,
  deleteDisabled = false,
  editTitle = "Edit",
  deleteTitle = "Delete",
  children,
}: {
  onEdit?: () => void;
  onDelete?: () => void;
  deleteDisabled?: boolean;
  editTitle?: string;
  deleteTitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      {children}
      {onEdit && (
        <Button
          variant="outline"
          size="icon-sm"
          onClick={onEdit}
          title={editTitle}
        >
          <Edit2 className="w-3.5 h-3.5" />
        </Button>
      )}
      {onDelete && (
        <Button
          variant="outline"
          size="icon-sm"
          onClick={onDelete}
          disabled={deleteDisabled}
          className={
            deleteDisabled
              ? "opacity-30 cursor-not-allowed"
              : "hover:text-destructive hover:bg-destructive/10"
          }
          title={deleteTitle}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      )}
    </div>
  );
}

const EMPTY_SENTINEL = "__EMPTY__";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export function SimpleSelect({
  value,
  onValueChange,
  options,
  placeholder = "Select...",
  size = "default",
  className,
  disabled = false,
  id,
}: {
  value: string;
  onValueChange: (val: string) => void;
  options: SelectOption[];
  placeholder?: string;
  size?: "sm" | "default";
  className?: string;
  disabled?: boolean;
  id?: string;
}) {
  const internalValue = value === "" ? EMPTY_SENTINEL : value;
  const selectedLabel =
    options.find((o) => o.value === value)?.label ?? placeholder;

  return (
    <Select
      value={internalValue}
      onValueChange={(val) => {
        if (val === null) return;
        onValueChange(val === EMPTY_SENTINEL ? "" : val);
      }}
      disabled={disabled}
    >
      <SelectTrigger id={id} size={size} className={cn("w-full", className)}>
        <SelectValue>{selectedLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((opt) => (
            <SelectItem
              key={opt.value === "" ? EMPTY_SENTINEL : opt.value}
              value={opt.value === "" ? EMPTY_SENTINEL : opt.value}
              disabled={opt.disabled}
            >
              {opt.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
