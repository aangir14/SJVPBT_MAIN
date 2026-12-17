"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Check, ChevronsUpDown, Info, Loader2, UserPlus, Users } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { FIELD_META } from "@/config/app";
import { todayIST } from "@/lib/format";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  createPledgeFormSchema,
  type CreatePledgeFormValues,
} from "@/lib/validations/pledges";
import {
  createPledgeAction,
  type CategoryDonorOption,
} from "@/server/pledges";

interface AddPledgeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categoryId: number;
  categoryName: string;
  donorOptions: CategoryDonorOption[];
}

export function AddPledgeDialog(props: AddPledgeDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open ? (
        <AddPledgeDialogBody
          key={props.categoryId}
          onOpenChange={props.onOpenChange}
          categoryId={props.categoryId}
          categoryName={props.categoryName}
          donorOptions={props.donorOptions}
        />
      ) : null}
    </Dialog>
  );
}

function AddPledgeDialogBody({
  onOpenChange,
  categoryId,
  categoryName,
  donorOptions,
}: Omit<AddPledgeDialogProps, "open">) {
  const router = useRouter();
  const [donorPopoverOpen, setDonorPopoverOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<CreatePledgeFormValues>({
    resolver: zodResolver(createPledgeFormSchema),
    defaultValues: {
      donorMode: donorOptions.length > 0 ? "existing" : "new",
      existingDonorId: "",
      newDonor: {
        fullName: "",
        phone: "",
        altPhone: "",
        email: "",
        address: "",
        city: "",
        notes: "",
      },
      pledgedAmountRupees: "",
      pledgeDate: todayIST(),
      dueDate: "",
      notes: "",
    },
  });

  const donorMode = useWatch({ control, name: "donorMode" });
  const selectedDonorId = useWatch({ control, name: "existingDonorId" });
  const selectedDonor = donorOptions.find(
    (d) => String(d.id) === selectedDonorId
  );

  const onSubmit = (values: CreatePledgeFormValues) => {
    setServerError(null);
    startTransition(async () => {
      const result = await createPledgeAction(categoryId, values);
      if (!result.success) {
        setServerError(result.error ?? "Could not add donor pledge.");
        return;
      }
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Add Donor / Pledge</DialogTitle>
        <DialogDescription>
          Record a pledge for <span className="font-medium">{categoryName}</span>{" "}
          by choosing an existing donor or creating a new donor profile.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        {serverError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        ) : null}

        {/* Donor Mode Switch */}
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
          <button
            type="button"
            onClick={() => setValue("donorMode", "existing")}
            disabled={isPending}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              donorMode === "existing"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Users className="h-4 w-4" />
            Existing Donor
          </button>
          <button
            type="button"
            onClick={() => setValue("donorMode", "new")}
            disabled={isPending}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              donorMode === "new"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <UserPlus className="h-4 w-4" />
            New Donor
          </button>
        </div>

        {donorMode === "existing" ? (
          <div className="space-y-1.5">
            <Label>Select Donor *</Label>
            <Controller
              name="existingDonorId"
              control={control}
              render={({ field }) => (
                <Popover
                  open={donorPopoverOpen}
                  onOpenChange={setDonorPopoverOpen}
                >
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={donorPopoverOpen}
                      disabled={isPending}
                      className="w-full justify-between font-normal"
                    >
                      {selectedDonor ? (
                        <span className="truncate">
                          {selectedDonor.fullName}
                          {selectedDonor.phone ? ` · ${selectedDonor.phone}` : ""}
                          {selectedDonor.city ? ` (${selectedDonor.city})` : ""}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          Search donor by name, phone, or city...
                        </span>
                      )}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[460px] max-w-[90vw] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Type name, phone, or city..." />
                      <CommandList>
                        <CommandEmpty>
                          No donor found. Switch to &ldquo;New Donor&rdquo; to create one.
                        </CommandEmpty>
                        <CommandGroup>
                          {donorOptions.map((donor) => {
                            const searchValue = [
                              donor.fullName,
                              donor.phone ?? "",
                              donor.city ?? "",
                            ].join(" ");
                            return (
                              <CommandItem
                                key={donor.id}
                                value={searchValue}
                                onSelect={() => {
                                  field.onChange(String(donor.id));
                                  setDonorPopoverOpen(false);
                                }}
                                className="flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <Check
                                    className={cn(
                                      "h-4 w-4 shrink-0",
                                      field.value === String(donor.id)
                                        ? "opacity-100"
                                        : "opacity-0"
                                    )}
                                  />
                                  <div className="truncate">
                                    <span className="font-medium">
                                      {donor.fullName}
                                    </span>
                                    <span className="ml-2 text-xs text-muted-foreground">
                                      {[donor.phone, donor.city]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </span>
                                  </div>
                                </div>
                                {donor.existingPledgedAmountPaise !== null ? (
                                  <span className="shrink-0 text-[11px] text-amber-700 font-medium tabular-nums">
                                    Current: {formatINR(donor.existingPledgedAmountPaise)}
                                  </span>
                                ) : null}
                              </CommandItem>
                            );
                          })}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              )}
            />
            {errors.existingDonorId ? (
              <p className="text-xs text-destructive">
                {errors.existingDonorId.message}
              </p>
            ) : null}
            {selectedDonor?.existingPledgedAmountPaise !== null &&
            selectedDonor?.existingPledgedAmountPaise !== undefined ? (
              <Alert className="border-sky-200 bg-sky-50 text-sky-900">
                <Info className="h-4 w-4 text-sky-700" />
                <AlertDescription className="text-xs">
                  This donor already has a pledge of{" "}
                  <strong>
                    {formatINR(selectedDonor.existingPledgedAmountPaise)}
                  </strong>{" "}
                  in {categoryName}. Saving will add this new promise to their
                  existing commitment and record it in Pledge Logs.
                </AlertDescription>
              </Alert>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-donor-name">
                {FIELD_META.donor.fullName.label} *
              </Label>
              <Input
                id="new-donor-name"
                placeholder={FIELD_META.donor.fullName.placeholder}
                disabled={isPending}
                {...register("newDonor.fullName")}
              />
              {errors.newDonor?.fullName ? (
                <p className="text-xs text-destructive">
                  {errors.newDonor.fullName.message}
                </p>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-donor-phone">
                  {FIELD_META.donor.phone.label}
                </Label>
                <Input
                  id="new-donor-phone"
                  placeholder={FIELD_META.donor.phone.placeholder}
                  disabled={isPending}
                  {...register("newDonor.phone")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-donor-city">
                  {FIELD_META.donor.city.label}
                </Label>
                <Input
                  id="new-donor-city"
                  placeholder={FIELD_META.donor.city.placeholder}
                  disabled={isPending}
                  {...register("newDonor.city")}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-donor-alt-phone">
                  {FIELD_META.donor.altPhone.label}
                </Label>
                <Input
                  id="new-donor-alt-phone"
                  placeholder={FIELD_META.donor.altPhone.placeholder}
                  disabled={isPending}
                  {...register("newDonor.altPhone")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-donor-email">
                  {FIELD_META.donor.email.label}
                </Label>
                <Input
                  id="new-donor-email"
                  type="email"
                  placeholder={FIELD_META.donor.email.placeholder}
                  disabled={isPending}
                  {...register("newDonor.email")}
                />
                {errors.newDonor?.email ? (
                  <p className="text-xs text-destructive">
                    {errors.newDonor.email.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-donor-address">
                {FIELD_META.donor.address.label}
              </Label>
              <Input
                id="new-donor-address"
                placeholder={FIELD_META.donor.address.placeholder}
                disabled={isPending}
                {...register("newDonor.address")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-donor-notes">
                {FIELD_META.donor.notes.label}
              </Label>
              <Input
                id="new-donor-notes"
                placeholder={FIELD_META.donor.notes.placeholder}
                disabled={isPending}
                {...register("newDonor.notes")}
              />
            </div>
          </div>
        )}

        <Separator />

        {/* Pledge Details */}
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="pledge-amount">
                {FIELD_META.pledge.pledgedAmountRupees.label} *
              </Label>
              <Input
                id="pledge-amount"
                inputMode="decimal"
                placeholder={FIELD_META.pledge.pledgedAmountRupees.placeholder}
                disabled={isPending}
                {...register("pledgedAmountRupees")}
              />
              {errors.pledgedAmountRupees ? (
                <p className="text-xs text-destructive">
                  {errors.pledgedAmountRupees.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pledge-date">
                {FIELD_META.pledge.pledgeDate.label} *
              </Label>
              <Input
                id="pledge-date"
                type="date"
                disabled={isPending}
                {...register("pledgeDate")}
              />
              {errors.pledgeDate ? (
                <p className="text-xs text-destructive">
                  {errors.pledgeDate.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pledge-due-date">
                {FIELD_META.pledge.dueDate.label}
              </Label>
              <Input
                id="pledge-due-date"
                type="date"
                disabled={isPending}
                {...register("dueDate")}
              />
              {errors.dueDate ? (
                <p className="text-xs text-destructive">
                  {errors.dueDate.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pledge-notes">{FIELD_META.pledge.notes.label}</Label>
            <Textarea
              id="pledge-notes"
              rows={2}
              placeholder={FIELD_META.pledge.notes.placeholder}
              disabled={isPending}
              {...register("notes")}
            />
          </div>
        </div>

        <DialogFooter>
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
            ) : (
              "Save pledge"
            )}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
