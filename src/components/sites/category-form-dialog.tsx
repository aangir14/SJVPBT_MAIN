"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  CATEGORY_STATUS_LABELS,
  FIELD_META,
  type CategoryStatus,
} from "@/config/app";
import { paiseToRupeesInput } from "@/lib/money";
import {
  categoryFormSchema,
  type CategoryFormValues,
} from "@/lib/validations/sites";
import {
  createCategoryAction,
  softDeleteCategoryAction,
  updateCategoryAction,
} from "@/server/categories";
import type { CategoryWithStats } from "@/server/sites";

interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  siteId: number;
  category?: CategoryWithStats;
  canDelete?: boolean;
  onDeleted?: () => void;
}

const CATEGORY_STATUSES: CategoryStatus[] = ["active", "completed", "on_hold"];

export function CategoryFormDialog({
  open,
  onOpenChange,
  siteId,
  category,
  canDelete = false,
  onDeleted,
}: CategoryFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <CategoryFormDialogBody
          key={category?.id ?? "new"}
          onOpenChange={onOpenChange}
          siteId={siteId}
          category={category}
          canDelete={canDelete}
          onDeleted={onDeleted}
        />
      ) : null}
    </Dialog>
  );
}

function CategoryFormDialogBody({
  onOpenChange,
  siteId,
  category,
  canDelete,
  onDeleted,
}: Omit<CategoryFormDialogProps, "open"> & { canDelete: boolean }) {
  const router = useRouter();
  const isEdit = Boolean(category);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: {
      name: category?.name ?? "",
      description: category?.description ?? "",
      targetAmountRupees: category
        ? paiseToRupeesInput(category.targetAmountPaise)
        : "",
      status: category?.status ?? "active",
      displayOrder: category ? String(category.displayOrder) : "1",
      notes: category?.notes ?? "",
    },
  });

  const onSubmit = (values: CategoryFormValues) => {
    setServerError(null);
    startTransition(async () => {
      const result = category
        ? await updateCategoryAction(category.id, values)
        : await createCategoryAction(siteId, values);

      if (!result.success) {
        setServerError(result.error ?? "Failed to save category.");
        return;
      }

      onOpenChange(false);
      router.refresh();
    });
  };

  const handleDelete = () => {
    if (!category) return;
    setServerError(null);
    startTransition(async () => {
      const result = await softDeleteCategoryAction(category.id);
      if (!result.success) {
        setServerError(result.error ?? "Could not delete category.");
        return;
      }
      onOpenChange(false);
      if (onDeleted) {
        onDeleted();
      } else {
        router.refresh();
      }
    });
  };

  return (
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit Category" : "Add Donation Category"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update category details and target amount."
              : "Create a donation category with a fundraising target for this site."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {serverError ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="cat-name">{FIELD_META.category.name.label} *</Label>
            <Input
              id="cat-name"
              placeholder={FIELD_META.category.name.placeholder}
              disabled={isPending}
              {...register("name")}
            />
            {errors.name ? (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cat-desc">
              {FIELD_META.category.description.label}
            </Label>
            <Input
              id="cat-desc"
              placeholder={FIELD_META.category.description.placeholder}
              disabled={isPending}
              {...register("description")}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-1">
              <Label htmlFor="cat-target">
                {FIELD_META.category.targetAmountRupees.label} *
              </Label>
              <Input
                id="cat-target"
                inputMode="decimal"
                placeholder={FIELD_META.category.targetAmountRupees.placeholder}
                disabled={isPending}
                {...register("targetAmountRupees")}
              />
              {errors.targetAmountRupees ? (
                <p className="text-xs text-destructive">
                  {errors.targetAmountRupees.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-status">
                {FIELD_META.category.status.label}
              </Label>
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={isPending}
                  >
                    <SelectTrigger id="cat-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORY_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {CATEGORY_STATUS_LABELS[status]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-order">
                {FIELD_META.category.displayOrder.label}
              </Label>
              <Input
                id="cat-order"
                inputMode="numeric"
                placeholder={FIELD_META.category.displayOrder.placeholder}
                disabled={isPending}
                {...register("displayOrder")}
              />
              {errors.displayOrder ? (
                <p className="text-xs text-destructive">
                  {errors.displayOrder.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cat-notes">{FIELD_META.category.notes.label}</Label>
            <Textarea
              id="cat-notes"
              rows={3}
              placeholder={FIELD_META.category.notes.placeholder}
              disabled={isPending}
              {...register("notes")}
            />
          </div>

          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            {isEdit && canDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleDelete}
                    disabled={isPending}
                  >
                    Confirm Delete
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmDelete(false)}
                    disabled={isPending}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setConfirmDelete(true)}
                  disabled={isPending}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Delete category
                </Button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : isEdit ? (
                  "Save changes"
                ) : (
                  "Create category"
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
  );
}
