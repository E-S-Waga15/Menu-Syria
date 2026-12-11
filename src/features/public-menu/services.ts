import { apiFetch, apiGetOrUndefined, IS_MOCK, mockDelay } from "@/lib/api/client";
import { applyRecoveredBusinessFields } from "@/lib/business-text";
import {
  governorates,
  menuCategories,
  menuItems,
  orders,
  regions,
  restaurants,
} from "@/lib/mock/data";
import type {
  CatalogOptionGroup,
  CurrencyCode,
  FulfillmentMode,
  LocalizedText,
  MenuCategory,
  MenuItem,
  OrderStatus,
  Restaurant,
  WhatsAppOrderItem,
} from "@/lib/types";

/** The real `/public/orders/:id` endpoint answers `businessName` as a plain
 * string (the project has no bilingual business names) — accept either that
 * or an `{ar,en}` shape, same defensive pattern as every other mapper here. */
const toLocalized = (value: unknown): LocalizedText => {
  if (value && typeof value === "object" && "ar" in value && "en" in value) {
    return value as LocalizedText;
  }
  const text = typeof value === "string" ? value : "";
  return { ar: text, en: text };
};

export interface PublicMenu {
  restaurant: Restaurant;
  categories: MenuCategory[];
  items: MenuItem[];
  governorateName: LocalizedText;
  regionName: LocalizedText;
  /** the business's plan expired — show the unavailable card, no menu */
  unavailable?: boolean;
}

// ---------------------------------------------------------------------------
// `GET /menu/:slug` response normalization
// ---------------------------------------------------------------------------
//
// `public.service.ts`'s `getPublicMenu` (backend) sends categories/items
// keyed by `businessId`, not `restaurantId`, and — critically — nests option
// groups inside `attributes.optionGroups` rather than at the item's top
// level (`attributes: i.attributes ?? { optionGroups: [] }`). Reading
// `item.optionGroups` directly, which is what `dish-modal.tsx` does, was
// always `undefined` against the real backend: every option/add-on picker
// on the live public menu silently never rendered. This mirrors the same
// unwrap `restaurant-dashboard/services.ts`'s `normalizeItem` already does
// for the owner-facing `/me/menu` and `/items` endpoints.

interface RawRecord {
  [key: string]: unknown;
}

function normalizePublicCategory(
  raw: RawRecord,
  restaurantId: string,
): MenuCategory {
  return {
    id: String(raw.id),
    restaurantId: String(raw.businessId ?? raw.restaurantId ?? restaurantId),
    name: raw.name as LocalizedText,
    sortOrder: Number(raw.sortOrder ?? 0),
    imageUrl:
      typeof raw.imageUrl === "string" && raw.imageUrl ? raw.imageUrl : undefined,
  };
}

function normalizePublicItem(raw: RawRecord, restaurantId: string): MenuItem {
  const attributes = (raw.attributes ?? {}) as RawRecord;
  const optionGroups =
    (attributes.optionGroups as CatalogOptionGroup[] | undefined) ??
    (raw.optionGroups as CatalogOptionGroup[] | undefined);
  const images = Array.isArray(raw.images) ? (raw.images as string[]) : [];

  return {
    id: String(raw.id),
    categoryId: String(raw.categoryId),
    restaurantId: String(raw.businessId ?? raw.restaurantId ?? restaurantId),
    name: raw.name as LocalizedText,
    description: raw.description as LocalizedText,
    price: Number(raw.price ?? 0),
    currency: raw.currency === "USD" ? "USD" : "SYP",
    imageUrl: String(raw.imageUrl ?? images[0] ?? ""),
    images: images.length ? images : undefined,
    optionGroups: optionGroups?.length ? optionGroups : undefined,
    isAvailable: raw.isAvailable !== false,
    sortOrder: Number(raw.sortOrder ?? 0),
  };
}

export async function getPublicMenu(
  slug: string,
): Promise<PublicMenu | undefined> {
  if (IS_MOCK) {
    const restaurant = restaurants.find((r) => r.slug === slug);
    if (!restaurant) return mockDelay(undefined);
    // Demo data ships one full menu; every restaurant serves it for now
    const categories = menuCategories
      .map((c) => ({ ...c, restaurantId: restaurant.id }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const items = menuItems.map((i) => ({
      ...i,
      restaurantId: restaurant.id,
    }));
    const governorateName = governorates.find(
      (g) => g.id === restaurant.governorateId,
    )?.name ?? { ar: "", en: "" };
    const regionName = regions.find((r) => r.id === restaurant.regionId)
      ?.name ?? { ar: "", en: "" };
    return mockDelay({
      restaurant,
      categories,
      items,
      governorateName,
      regionName,
    });
  }
  const raw = await apiGetOrUndefined<{
    restaurant: Restaurant;
    categories: RawRecord[];
    items: RawRecord[];
    governorateName: LocalizedText;
    regionName: LocalizedText;
    unavailable?: boolean;
  }>(`/menu/${slug}`);
  if (!raw) return undefined;
  const restaurantId = raw.restaurant.id;
  return {
    restaurant: applyRecoveredBusinessFields(raw.restaurant),
    categories: raw.categories.map((c) => normalizePublicCategory(c, restaurantId)),
    items: raw.items.map((i) => normalizePublicItem(i, restaurantId)),
    governorateName: raw.governorateName,
    regionName: raw.regionName,
    unavailable: raw.unavailable === true,
  };
}

// ---------------------------------------------------------------------------
// Guest ordering
// ---------------------------------------------------------------------------

/**
 * What the backend returns after a customer places an order through the
 * platform (`POST /public/businesses/:slug/orders`). The `whatsappLink` is
 * how the order physically reaches the business — the public endpoint both
 * records the order and builds the message that hands it over.
 */
export interface ExternalOrderResponse {
  id: string;
  businessId: string;
  status: string;
  totalAmount: number;
  customerName: string;
  customerPhone: string;
  notes: string | null;
  createdAt: string;
  items: {
    itemId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
  whatsappLink: string | null;
}

export interface ExternalOrderInput {
  customerName: string;
  customerPhone: string;
  notes?: string;
  /** routes the WhatsApp order link to that branch's own phone instead of
   * the business's main number */
  branchId?: string;
  /** how the order is meant to reach the customer. Not live on the backend
   * yet, see update-backend-orders.md §2 — today's order record has no
   * fulfillment/delivery fields at all despite the cart already collecting
   * this. */
  fulfillmentMode?: FulfillmentMode;
  /** only sent when `fulfillmentMode` is "delivery" */
  deliveryAddress?: string;
  /** only sent for a delivery order with a non-zero fee — already folded
   * into the order's own total server-side */
  deliveryFee?: number;
  /** real menu/catalog item UUIDs — offer bundles use synthetic `offer-` ids
   * and cannot be submitted through this endpoint yet */
  items: {
    itemId: string;
    quantity: number;
    /** the options the customer picked, by id within their group — a
     * "customAmount" group's pick also carries the customer-typed final
     * price as `amount`, since there's no predefined option for the
     * backend to look a price up by id for (see update.md) */
    options?: { id: string; amount?: number }[];
    /** a note on this one line only ("بدون بصل") — distinct from the
     * order-level `notes` above. Not live on the backend yet, see
     * update-backend-orders.md §2. */
    notes?: string;
  }[];
}

/** Place a guest order through the platform. */
export async function placeExternalOrder(
  slug: string,
  input: ExternalOrderInput,
): Promise<ExternalOrderResponse> {
  if (IS_MOCK) {
    return mockDelay<ExternalOrderResponse>({
      id: "mock-order-id",
      businessId: "",
      status: "pending",
      totalAmount: 0,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      notes: input.notes ?? null,
      createdAt: new Date().toISOString(),
      items: [],
      whatsappLink: null,
    });
  }
  return apiFetch(`/public/businesses/${slug}/orders`, {
    method: "POST",
    body: input,
  });
}

// ---------------------------------------------------------------------------
// Order tracking — public, no-login read of one order's own status, by its
// (unguessable) id. See update-backend-orders.md's Phase 2 section — not a
// real backend endpoint yet.
// ---------------------------------------------------------------------------

export interface PublicOrderTrackingItem {
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface PublicOrderTracking {
  id: string;
  businessName: LocalizedText;
  businessSlug: string;
  businessLogoUrl?: string;
  status: OrderStatus;
  totalAmount: number;
  currency: CurrencyCode;
  fulfillmentMode?: FulfillmentMode;
  deliveryAddress?: string;
  items: PublicOrderTrackingItem[];
  createdAt: string;
}

/** `GET /public/orders/:id` — no auth, meant to be opened straight from the
 * order-confirmation screen/link, same unguessable-id-as-the-only-secret
 * model most delivery apps use for a guest tracking link. */
export async function getPublicOrderTracking(
  id: string,
): Promise<PublicOrderTracking | undefined> {
  if (IS_MOCK) {
    const order = orders.find((o) => o.id === id);
    if (!order) return mockDelay(undefined);
    const restaurant = restaurants.find((r) => r.id === order.restaurantId);
    return mockDelay({
      id: order.id,
      businessName: restaurant?.name ?? { ar: "", en: "" },
      businessSlug: restaurant?.slug ?? "",
      businessLogoUrl: restaurant?.logoUrl,
      status: order.status,
      totalAmount: order.total,
      currency: "SYP",
      fulfillmentMode: order.fulfillmentMode,
      deliveryAddress: order.deliveryAddress,
      items: order.lines.map((line) => ({
        name: line.name.ar,
        quantity: line.quantity,
        unitPrice: line.price,
        lineTotal: line.price * line.quantity,
      })),
      createdAt: order.createdAt,
    });
  }
  const raw = await apiGetOrUndefined<RawRecord>(`/public/orders/${id}`);
  if (!raw) return undefined;
  return {
    id: String(raw.id),
    businessName: toLocalized(raw.businessName),
    businessSlug: String(raw.businessSlug ?? ""),
    businessLogoUrl:
      typeof raw.businessLogoUrl === "string" ? raw.businessLogoUrl : undefined,
    status: (raw.status as OrderStatus) ?? "pending",
    totalAmount: Number(raw.totalAmount ?? 0),
    currency: raw.currency === "USD" ? "USD" : "SYP",
    fulfillmentMode: raw.fulfillmentMode as FulfillmentMode | undefined,
    deliveryAddress:
      typeof raw.deliveryAddress === "string" ? raw.deliveryAddress : undefined,
    items: Array.isArray(raw.items)
      ? (raw.items as RawRecord[]).map((item) => ({
          name: String(item.name ?? ""),
          quantity: Number(item.quantity ?? 0),
          unitPrice: Number(item.unitPrice ?? 0),
          lineTotal: Number(item.lineTotal ?? 0),
        }))
      : [],
    createdAt: String(raw.createdAt ?? ""),
  };
}

// ---------------------------------------------------------------------------
// Analytics event tracking — public, no token, fire-and-forget
// ---------------------------------------------------------------------------

/** A visitor opened this item's details — once per open. */
export function trackItemView(itemId: string): void {
  if (IS_MOCK || !itemId) return;
  void apiFetch(`/public/items/${itemId}/view`, { method: "POST" }).catch(
    () => {
      // the stat is lost, not the visitor's action — never surface this
    },
  );
}

/** A visitor pressed "add to cart" for this item. */
export function trackItemCartAdd(itemId: string): void {
  if (IS_MOCK || !itemId) return;
  void apiFetch(`/public/items/${itemId}/cart-add`, { method: "POST" }).catch(
    () => {},
  );
}

// ---------------------------------------------------------------------------
// WhatsApp order logging — not yet a real backend endpoint, see update.md
// ---------------------------------------------------------------------------

/**
 * What the "order via WhatsApp" button hands the backend to log — this path
 * never touches `placeExternalOrder`/`POST .../orders` (that endpoint
 * validates against real catalog item ids and rejects an offer bundle's
 * synthetic `offer-` id), so an order placed this way was otherwise invisible
 * to the backend entirely: the customer leaves for WhatsApp and nothing is
 * ever recorded. This is purely a log of the attempt — fire-and-forget, never
 * blocks or fails the WhatsApp hand-off itself.
 */
export interface WhatsAppOrderLogInput {
  customerName: string;
  customerPhone: string;
  fulfillment: FulfillmentMode;
  /** only meaningful when `fulfillment` is "delivery" */
  address?: string;
  /** only meaningful when `fulfillment` is "pickup" — "HH:mm" or "asap" */
  pickupTime?: string;
  /** only meaningful when `fulfillment` is "dineIn" */
  tableNumber?: string;
  branchId?: string;
  notes?: string;
  /** plain text per line — an offer bundle has no catalog item id to look
   * up, so this logs the same name/price text the WhatsApp message itself
   * already shows rather than requiring a real item id */
  items: WhatsAppOrderItem[];
  /** only sent for a delivery order with a non-zero fee — already folded
   * into `total` */
  deliveryFee?: number;
  total: number;
  currency: "SYP" | "USD";
}

/** Logs an order placed via the plain WhatsApp hand-off — see
 * `WhatsAppOrderLogInput` for why this needs its own endpoint. */
export function recordWhatsAppOrder(
  slug: string,
  input: WhatsAppOrderLogInput,
): void {
  if (IS_MOCK) return;
  void apiFetch(`/public/businesses/${slug}/whatsapp-orders`, {
    method: "POST",
    body: input,
  }).catch(() => {
    // the log entry is lost, not the customer's order — the WhatsApp
    // message itself already carries everything the business needs
  });
}
