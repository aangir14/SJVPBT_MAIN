"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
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
import { FIELD_META, SITE_STATUS_LABELS, type SiteStatus } from "@/config/app";
import { siteFormSchema, type SiteFormValues } from "@/lib/validations/sites";
import {
  createSiteAction,
  softDeleteSiteAction,
  updateSiteAction,
  type SiteWithStats,
} from "@/server/sites";

interface SiteFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  site?: SiteWithStats;
  canDelete?: boolean;
}

const SITE_STATUSES: SiteStatus[] = ["active", "completed", "on_hold"];

export function SiteFormDialog({
  open,
  onOpenChange,
  site,
  canDelete = false,
}: SiteFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <SiteFormDialogBody
          key={site?.id ?? "new"}
          onOpenChange={onOpenChange}
          site={site}
          canDelete={canDelete}
        />
      ) : null}
    </Dialog>
  );
}

function SiteFormDialogBody({
  onOpenChange,
  site,
  canDelete,
}: Omit<SiteFormDialogProps, "open"> & { canDelete: boolean }) {
  const router = useRouter();
  const isEdit = Boolean(site);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<SiteFormValues>({
    resolver: zodResolver(siteFormSchema),
    defaultValues: {
      name: site?.name ?? "",
      shortDescription: site?.shortDescription ?? "",
      address: site?.address ?? "",
      city: site?.city ?? "",
      status: site?.status ?? "active",
      startDate: site?.startDate ?? "",
      notes: site?.notes ?? "",
    },
  });

  const onSubmit = (values: SiteFormValues) => {
    setServerError(null);
    startTransition(async () => {
      const result = site
        ? await updateSiteAction(site.id, values)
        : await createSiteAction(values);

      if (!result.success) {
        setServerError(result.error ?? "Failed to save site.");
        return;
      }

      onOpenChange(false);
      router.refresh();
    });
  };

  const handleDelete = () => {
    if (!site) return;
    setServerError(null);
    startTransition(async () => {
      const result = await softDeleteSiteAction(site.id);
      if (!result.success) {
        setServerError(result.error ?? "Could not delete site.");
        return;
      }
      onOpenChange(false);
      router.push("/sites");
      router.refresh();
    });
  };

  return (
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Site" : "Add New Site"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update project site details and status."
              : "Create a new temple project site to group donation categories."}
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
            <Label htmlFor="site-name">{FIELD_META.site.name.label} *</Label>
            <Input
              id="site-name"
              placeholder={FIELD_META.site.name.placeholder}
              disabled={isPending}
              {...register("name")}
            />
            {errors.name ? (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="site-short-desc">
              {FIELD_META.site.shortDescription.label}
            </Label>
            <Input
              id="site-short-desc"
              placeholder={FIELD_META.site.shortDescription.placeholder}
              disabled={isPending}
              {...register("shortDescription")}
            />
            {errors.shortDescription ? (
              <p className="text-xs text-destructive">
                {errors.shortDescription.message}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="site-city">{FIELD_META.site.city.label}</Label>
              <Input
                id="site-city"
                placeholder={FIELD_META.site.city.placeholder}
                disabled={isPending}
                {...register("city")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="site-status">
                {FIELD_META.site.status.label}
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
                    <SelectTrigger id="site-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SITE_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {SITE_STATUS_LABELS[status]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="site-address">
                {FIELD_META.site.address.label}
              </Label>
              <Input
                id="site-address"
                placeholder={FIELD_META.site.address.placeholder}
                disabled={isPending}
                {...register("address")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="site-start-date">
                {FIELD_META.site.startDate.label}
              </Label>
              <Input
                id="site-start-date"
                type="date"
                disabled={isPending}
                {...register("startDate")}
              />
              {errors.startDate ? (
                <p className="text-xs text-destructive">
                  {errors.startDate.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="site-notes">{FIELD_META.site.notes.label}</Label>
            <Textarea
              id="site-notes"
              rows={3}
              placeholder={FIELD_META.site.notes.placeholder}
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
                  Delete site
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
                  "Create site"
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
  );
}
