"use client";

import { resolveCurrency } from "@/lib/currency";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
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
import { LoadingSpinner } from "@/components/shared/loading-spinner";
import { Price } from "@/components/shared/price";
import { SafeImage } from "@/components/shared/safe-image";
import { ALL_CATEGORIES } from "@/features/restaurant-dashboard/components/menu-category-bar";
import { openOrderPrint } from "@/features/restaurant-dashboard/lib/print-order";
import {
  createDashboardOrder,
  getMyMenu,
  getMyRestaurant,
  issueInvoice,
} from "@/features/restaurant-dashboard/services";
import { fmt, useI18n } from "@/i18n/client";
import { ApiError } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import { toast } from "@/lib/toast";
import type { CatalogOption, CatalogOptionGroup, FulfillmentMode, MenuItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { lineUnitPrice, type CartLine, type CartOption } from "@/stores/cart-store";

/** One line on the ticket — same option shape the public cart uses
 * (`CartOption`/`lineUnitPrice`, reused as-is), plus the one thing only a
 * cashier can do: type a different price than the catalog's own. */
interface PosLine {
  key: string;
  item: MenuItem;
  options: CartOption[];
  quantity: number;
  overridePrice?: number;
}

const lineKey = (itemId: string, options: CatalogOption[]) =>
  `${itemId}|${options.map((o) => o.id).sort().join(",")}`;

function priceFor(line: PosLine): number {
  return line.overridePrice ?? lineUnitPrice(line as unknown as CartLine);
}

/**
 * A dedicated full page (not a dialog) for the owner/cashier to key in a
 * phone-in or walk-in order — laid out like a real till: the running ticket
 * pinned to one physical side of the screen, the product grid to the
 * other, **by screen side, not by language direction** (a deliberate,
 * one-off exception to this app's usual logical-properties/RTL-first rule
 * — a cashier's muscle memory lives on a fixed physical layout, the same
 * way a real POS terminal never mirrors for Arabic). The outer two-column
 * row is forced `dir="ltr"` purely to pin column order; every panel inside
 * restores the page's own `dir` so Arabic text still reads correctly.
 */
export function CashierPage() {
  const { t, lang, dir } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: menu } = useQuery({ queryKey: queryKeys.me.menu, queryFn: getMyMenu });
  const { data: business } = useQuery({
    queryKey: queryKeys.me.business,
    queryFn: getMyRestaurant,
  });

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>(ALL_CATEGORIES);
  const [lines, setLines] = useState<PosLine[]>([]);
  const [optionsFor, setOptionsFor] = useState<MenuItem | null>(null);
  const [editingPriceKey, setEditingPriceKey] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState("");

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [fulfillmentMode, setFulfillmentMode] = useState<FulfillmentMode>("dineIn");
  const [tableNumber, setTableNumber] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryFee, setDeliveryFee] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const base = `/${lang}/dashboard`;

  if (!menu) return <LoadingSpinner />;

  const items = menu.items.filter((item) => {
    if (item.isAvailable === false) return false;
    if (category !== ALL_CATEGORIES && item.categoryId !== category) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return item.name.ar.toLowerCase().includes(q) || item.name.en.toLowerCase().includes(q);
  });

  const addLine = (item: MenuItem, options: CartOption[], quantity = 1) => {
    const key = lineKey(item.id, options);
    setLines((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) =>
          l.key === key ? { ...l, quantity: l.quantity + quantity } : l,
        );
      }
      return [...prev, { key, item, options, quantity }];
    });
  };

  const handleItemClick = (item: MenuItem) => {
    if (item.optionGroups && item.optionGroups.length > 0) {
      setOptionsFor(item);
    } else {
      addLine(item, [], 1);
    }
  };

  const setQuantity = (key: string, next: number) => {
    setLines((prev) =>
      next <= 0
        ? prev.filter((l) => l.key !== key)
        : prev.map((l) => (l.key === key ? { ...l, quantity: next } : l)),
    );
  };

  const removeLine = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));

  const startPriceEdit = (line: PosLine) => {
    setEditingPriceKey(line.key);
    setPriceDraft(String(priceFor(line)));
  };

  const commitPriceEdit = (key: string) => {
    const value = Number(priceDraft);
    setLines((prev) =>
      prev.map((l) =>
        l.key === key && Number.isFinite(value) && value >= 0
          ? { ...l, overridePrice: value }
          : l,
      ),
    );
    setEditingPriceKey(null);
  };

  const itemsTotal = lines.reduce((sum, l) => sum + priceFor(l) * l.quantity, 0);
  const feeNumber = fulfillmentMode === "delivery" ? Number(deliveryFee) || 0 : 0;
  const total = itemsTotal + feeNumber;
  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);

  const submit = async () => {
    if (lines.length === 0) {
      toast.error(t.dashboard.orderMustHaveOneItem);
      return;
    }
    setSubmitting(true);
    try {
      const order = await createDashboardOrder({
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        fulfillmentMode,
        tableNumber:
          fulfillmentMode === "dineIn" && tableNumber.trim()
            ? Number(tableNumber)
            : undefined,
        deliveryAddress: fulfillmentMode === "delivery" ? deliveryAddress.trim() : undefined,
        deliveryFee: fulfillmentMode === "delivery" ? feeNumber : undefined,
        notes: notes.trim() || undefined,
        items: lines.map((l) => ({
          itemId: l.item.id,
          quantity: l.quantity,
          options: l.options.length
            ? l.options.map((o) => ({ id: o.id, priceDelta: o.priceDelta }))
            : undefined,
          unitPrice: l.overridePrice,
        })),
      });
      if (business?.invoicingEnabled) {
        try {
          const invoice = await issueInvoice({ orderId: order.id });
          order.invoiceId = invoice.id;
        } catch {
          // the order itself is real either way
        }
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.me.orders });
      toast.success(t.dashboard.orderCreated);
      void openOrderPrint(order, business, lang, () =>
        toast.error(t.dashboard.orderHasNoInvoiceYet),
      );
      router.push(`${base}/orders`);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
    } finally {
      setSubmitting(false);
    }
  };

  const BackIcon = dir === "rtl" ? ChevronRight : ChevronLeft;

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => router.push(`${base}/orders`)}
        className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-primary"
      >
        <BackIcon className="size-4" />
        {t.dashboard.backToOrders}
      </button>

      {/* forced ltr: pins the ticket to the physical left and the product
          grid to the physical right regardless of page language — see the
          component doc comment */}
      <div className="grid gap-4 lg:grid-cols-[360px_1fr]" dir="ltr">
        {/* LEFT — the running ticket */}
        <div
          className="order-1 flex max-h-[calc(100dvh-10rem)] flex-col rounded-2xl border border-border/60 bg-card"
          dir={dir}
        >
          <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
            <h2 className="font-heading text-sm font-bold text-muted-foreground">
              {t.dashboard.currentOrder}
            </h2>
            {lines.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {t.dashboard.posEmptyTicket}
              </p>
            ) : (
              lines.map((line) => (
                <div
                  key={line.key}
                  className="rounded-xl border border-border/60 p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {line.item.name[lang]}
                      </p>
                      {line.options.length > 0 && (
                        <p className="truncate text-xs text-muted-foreground">
                          {line.options.map((o) => o.id).join("، ")}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => removeLine(line.key)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="outline"
                        onClick={() => setQuantity(line.key, line.quantity - 1)}
                      >
                        <Minus className="size-3.5" />
                      </Button>
                      <span className="w-6 text-center text-sm font-bold tabular-nums">
                        {line.quantity}
                      </span>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="outline"
                        onClick={() => setQuantity(line.key, line.quantity + 1)}
                      >
                        <Plus className="size-3.5" />
                      </Button>
                    </div>

                    {editingPriceKey === line.key ? (
                      <div className="flex items-center gap-1">
                        <Input
                          autoFocus
                          dir="ltr"
                          inputMode="numeric"
                          value={priceDraft}
                          onChange={(e) => setPriceDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitPriceEdit(line.key);
                          }}
                          className="h-8 w-20 text-end"
                        />
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => commitPriceEdit(line.key)}
                        >
                          <Check className="size-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startPriceEdit(line)}
                        className={cn(
                          "flex items-center gap-1 rounded-full px-2 py-1 text-sm font-bold hover:bg-surface-container-high",
                          line.overridePrice !== undefined
                            ? "text-zest-soft-foreground"
                            : "text-primary",
                        )}
                        title={t.dashboard.posEditPrice}
                      >
                        <Pencil className="size-3" />
                        <Price amount={priceFor(line) * line.quantity} currency={resolveCurrency(line.item.currency)} lang={lang} />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 border-t border-dashed border-border p-3.5">
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={t.dashboard.customerName}
                aria-label={t.dashboard.customerName}
                className="h-9"
              />
              <Input
                dir="ltr"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder={t.dashboard.customerPhone}
                aria-label={t.dashboard.customerPhone}
                className="h-9"
              />
            </div>

            <Select
              value={fulfillmentMode}
              onValueChange={(v) => setFulfillmentMode(v as FulfillmentMode)}
              items={{
                dineIn: t.dashboard.fulfillmentDineIn,
                pickup: t.dashboard.fulfillmentPickup,
                delivery: t.dashboard.fulfillmentDelivery,
              }}
            >
              <SelectTrigger className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dineIn">{t.dashboard.fulfillmentDineIn}</SelectItem>
                <SelectItem value="pickup">{t.dashboard.fulfillmentPickup}</SelectItem>
                <SelectItem value="delivery">{t.dashboard.fulfillmentDelivery}</SelectItem>
              </SelectContent>
            </Select>

            {fulfillmentMode === "dineIn" && (
              <Input
                dir="ltr"
                inputMode="numeric"
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                placeholder={t.menu.tableNumber}
                aria-label={t.menu.tableNumber}
                className="h-9 w-28"
              />
            )}
            {fulfillmentMode === "delivery" && (
              <div className="grid grid-cols-2 gap-2">
                <Input
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder={t.dashboard.deliveryAddressLabel}
                  aria-label={t.dashboard.deliveryAddressLabel}
                  className="col-span-2 h-9"
                />
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={deliveryFee}
                  onChange={(e) => setDeliveryFee(e.target.value)}
                  placeholder={t.dashboard.deliveryFeeLabel}
                  aria-label={t.dashboard.deliveryFeeLabel}
                  className="h-9"
                />
              </div>
            )}

            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.menu.orderNotes}
              aria-label={t.menu.orderNotes}
              className="h-9"
            />

            <div className="flex items-center justify-between border-t border-dashed border-border pt-3">
              <span className="font-bold">{t.dashboard.orderTotal}</span>
              <Price amount={total} currency={resolveCurrency(lines[0]?.item.currency)} lang={lang} className="font-bold text-primary text-lg" />
            </div>
            <Button className="w-full" loading={submitting} onClick={() => void submit()}>
              {fmt(t.dashboard.posCompleteOrder, { count: itemCount })}
            </Button>
          </div>
        </div>

        {/* RIGHT — product selection */}
        <div className="order-2 space-y-3" dir={dir}>
          <div className="relative">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.dashboard.searchItems}
              aria-label={t.dashboard.searchItems}
              className="h-11 rounded-full ps-11"
            />
          </div>

          <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            <button
              type="button"
              onClick={() => setCategory(ALL_CATEGORIES)}
              className={cn(
                "shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                category === ALL_CATEGORIES
                  ? "bg-primary text-primary-foreground"
                  : "bg-surface-container text-foreground/70 hover:bg-surface-container-high",
              )}
            >
              {t.dashboard.allCategories}
            </button>
            {menu.categories
              .slice()
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={cn(
                    "shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                    category === c.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-surface-container text-foreground/70 hover:bg-surface-container-high",
                  )}
                >
                  {c.name[lang]}
                </button>
              ))}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleItemClick(item)}
                className="group overflow-hidden rounded-2xl border border-border/60 bg-card text-start transition-colors duration-150 hover:border-primary/40 active:scale-[0.98]"
              >
                <SafeImage
                  src={item.imageUrl}
                  alt=""
                  width={200}
                  height={140}
                  unoptimized
                  className="aspect-[4/3] w-full object-cover"
                  fallbackClassName="aspect-[4/3] w-full"
                />
                <div className="p-2.5">
                  <p className="truncate text-sm font-semibold">{item.name[lang]}</p>
                  <Price
                    amount={item.price}
                    currency={item.currency ?? "SYP"}
                    lang={lang}
                    className="text-xs font-bold text-primary"
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <PosItemOptionsDialog
        item={optionsFor}
        onClose={() => setOptionsFor(null)}
        onAdd={(options, quantity) => {
          if (optionsFor) addLine(optionsFor, options, quantity);
          setOptionsFor(null);
        }}
      />
    </div>
  );
}

/**
 * A compact, cashier-speed stand-in for the storefront's `DishModal` — same
 * single/multiple/customAmount selection rules (see `toggleOption`/
 * `setCustomAmount` there), none of the customer-facing extras (carousel,
 * closed-business warning, view tracking) that don't apply at the counter.
 */
function PosItemOptionsDialog({
  item,
  onClose,
  onAdd,
}: {
  item: MenuItem | null;
  onClose: () => void;
  onAdd: (options: CartOption[], quantity: number) => void;
}) {
  const { t, lang } = useI18n();
  const [selected, setSelected] = useState<CartOption[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [customAmountText, setCustomAmountText] = useState<Record<string, string>>({});

  const [seededFor, setSeededFor] = useState<string | null>(null);
  if (item && item.id !== seededFor) {
    setSeededFor(item.id);
    setSelected([]);
    setQuantity(1);
    setCustomAmountText({});
  }

  if (!item) return null;

  const unmetRequiredSingleGroup = (item.optionGroups ?? []).find(
    (g) =>
      g.required &&
      g.selectionType === "single" &&
      !selected.some((o) => g.options.some((go) => go.id === o.id)),
  );

  const toggleOption = (group: CatalogOptionGroup, option: CatalogOption) => {
    if (group.selectionType !== "single" && unmetRequiredSingleGroup) {
      toast.error(
        fmt(t.common.selectRequiredOption, { group: unmetRequiredSingleGroup.id }),
      );
      return;
    }
    setSelected((prev) => {
      const withoutCustomAmount = prev.filter((o) => o.selectionType !== "customAmount");
      const withoutGroup = withoutCustomAmount.filter(
        (o) => !group.options.some((go) => go.id === o.id),
      );
      const wasSelected = withoutCustomAmount.some((o) => o.id === option.id);
      if (group.selectionType === "single") {
        return wasSelected
          ? withoutGroup
          : [...withoutGroup, { ...option, selectionType: "single" as const }];
      }
      return wasSelected
        ? withoutCustomAmount.filter((o) => o.id !== option.id)
        : [...withoutCustomAmount, { ...option, selectionType: "multiple" as const }];
    });
    setCustomAmountText({});
  };

  const setCustomAmount = (group: CatalogOptionGroup, text: string) => {
    setCustomAmountText((prev) => ({ ...prev, [group.id]: text }));
    const amount = Number(text);
    const isValid = text.trim() !== "" && Number.isFinite(amount) && amount > 0;
    setSelected(() =>
      isValid
        ? [{ id: group.id, priceDelta: amount - item.price, selectionType: "customAmount" as const }]
        : [],
    );
  };

  const confirm = () => {
    const missingGroup = (item.optionGroups ?? []).find((group) => {
      if (!group.required) return false;
      return !selected.some(
        (o) => o.id === group.id || group.options.some((go) => go.id === o.id),
      );
    });
    if (missingGroup) {
      toast.error(fmt(t.common.selectRequiredOption, { group: missingGroup.id }));
      return;
    }
    onAdd(selected, quantity);
  };

  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{item.name[lang]}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 px-4 pb-2">
          {(item.optionGroups ?? []).map((group) => (
            <div key={group.id}>
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                {group.id}
                {group.required && <span className="text-primary">*</span>}
              </h3>
              {group.selectionType === "customAmount" ? (
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  className="mt-2 h-10"
                  value={customAmountText[group.id] ?? ""}
                  onChange={(e) => setCustomAmount(group, e.target.value)}
                />
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {group.options.map((option) => {
                    const isSelected = selected.some((o) => o.id === option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => toggleOption(group, option)}
                        className={cn(
                          "flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border hover:bg-surface-container",
                        )}
                      >
                        {option.id}
                        {option.priceDelta !== 0 && (
                          <Price
                            amount={option.priceDelta}
                            currency={item.currency ?? "SYP"}
                            lang={lang}
                            className="text-xs"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          <div className="flex items-center justify-between border-t border-dashed border-border pt-3">
            <Label>{t.dashboard.itemsCountSuffix}</Label>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="icon-sm"
                variant="outline"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              >
                <Minus className="size-3.5" />
              </Button>
              <span className="w-6 text-center text-sm font-bold tabular-nums">
                {quantity}
              </span>
              <Button
                type="button"
                size="icon-sm"
                variant="outline"
                onClick={() => setQuantity((q) => q + 1)}
              >
                <Plus className="size-3.5" />
              </Button>
            </div>
          </div>
        </div>
        <DialogFooter className="px-4 pb-4">
          <Button className="w-full" onClick={confirm}>
            {t.menu.addToCart}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
