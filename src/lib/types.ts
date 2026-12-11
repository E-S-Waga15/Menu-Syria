/**
 * Domain contracts shared across the platform.
 * These mirror the future REST API payloads — when the backend lands,
 * only `lib/api/client.ts` needs a base URL, the shapes stay identical.
 */

export type SubscriptionStatus =
  | "active"
  | "inactive"
  | "suspended"
  | "expired"
  | "pending";

export interface LocalizedText {
  ar: string;
  en: string;
}

export interface Governorate {
  id: string;
  name: LocalizedText;
}

export interface Region {
  id: string;
  governorateId: string;
  name: LocalizedText;
}

/** A physical location of a restaurant/store — the API's `name`, `address`
 * and `phone` are plain strings, not localized. */
export interface Branch {
  id: string;
  businessId: string;
  districtId: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  /** optional — a branch with none falls back to the generic branch icon
   * everywhere it's shown, same as before this field existed */
  logoUrl?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * A branch as the public storefront endpoints embed it (`GET /restaurants/
 * :slug`, `/stores/:slug`, `/public/businesses/:slug`, and nested under
 * `restaurant` in `/menu/:slug`) — lighter than the owner-facing `Branch`:
 * no `businessId` (implicit — it's always this business) and no
 * `createdAt`/`updatedAt`.
 */
export interface PublicBranch {
  id: string;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  /** this one number doubles as both the branch's phone and WhatsApp */
  phone: string;
  governorateId: string | null;
  districtId: string;
  /** optional — falls back to the generic branch icon when absent */
  logoUrl?: string;
}

/**
 * The backend only returns an Arabic `name` and a coarse `category` — no
 * English translation and no direct RESTAURANT/STORE flag. The slug is
 * stable, so the frontend maps it to an English label and to our own
 * business-type split (see `BUSINESS_SUB_TYPE_LABELS` and
 * `getBusinessSubTypes` in `features/marketing/services`).
 */
export interface BusinessSubType {
  id: string;
  name: string;
  category: "food_beverage" | "retail_goods";
  slug: string;
}

export interface RestaurantTheme {
  primaryColor: string;
  secondaryColor: string;
}

/**
 * Shared shape for anything that sells through the platform —
 * restaurants publish menus, stores publish product catalogs.
 */
/**
 * Lightweight contact info for the Menu Syria agent who onboarded a
 * business — just enough to show "who activated your subscription and how
 * to reach them" on the owner's own dashboard. The full `Agent` profile
 * (bio, photo, commission rate…) is a separate, public-facing type; this
 * is deliberately narrower since it only ever appears on an owner's own
 * `/me/restaurant`/`/me/store` read.
 */
export interface BusinessAgent {
  id: string;
  name: string;
  /** optional until the backend adds it — see update.md; falls back to a
   * generic icon avatar until then */
  photoUrl?: string;
  governorateId: string;
  /** one or two region ids, matching Agent.regionIds — see update.md */
  regionIds: string[];
  phone: string;
  whatsapp: string;
  instagram?: string;
  facebook?: string;
}

export interface Business {
  id: string;
  slug: string;
  name: LocalizedText;
  /** overrides just the label shown for the "main" entry in a branch
   * picker (the business details page, the cart's branch picker, the
   * dashboard's own branches page) — the business's real `name` is
   * untouched everywhere else. Absent/empty falls back to `name`. */
  mainBranchName?: string;
  description: LocalizedText;
  logoUrl: string;
  coverImages: string[];
  governorateId: string;
  regionId: string;
  address: LocalizedText;
  location: { lat: number; lng: number };
  phone: string;
  whatsapp: string;
  instagram?: string;
  facebook?: string;
  theme: RestaurantTheme;
  rating: number;
  isOpen: boolean;
  /** display-only reopen time (e.g. "٩:٠٠ ص") shown when closed — not a
   * real schedule, just enough for the closed-state copy on the storefront */
  opensAt?: LocalizedText;
  status: SubscriptionStatus;
  planExpiresAt: string;
  /** when the current plan period started — paired with `planExpiresAt`
   * for "X days remaining" and a start/end display. Absent on a business
   * that predates this field. */
  planStartedAt?: string;
  /** the active plan's display name (e.g. "Premium") — absent falls back
   * to a generic label instead of a hardcoded one. */
  planName?: string;
  /** the business's current subscription as the admin console reads it —
   * the active one, else the newest. `null` when it never had one. Only on
   * the admin list/detail reads. */
  subscription?: BusinessSubscriptionSummary | null;
  /** the Menu Syria agent who onboarded this business, if any — present
   * only on the owner's own `/me/restaurant`/`/me/store` read, never on
   * public storefront reads. Absent/`null` means the business signed up
   * without an agent (or predates this field). */
  agent?: BusinessAgent | null;
  /** set by the public endpoints for a business whose plan expired: the page
   * shows only identity and the WhatsApp number, never a menu */
  unavailable?: boolean;
  /** order channels the plan covers; omitted means both are available.
   * `orderChannels.includes("platform")` is the single source of truth for
   * whether the owner's current plan unlocks the whole order-management
   * suite (the platform-order board, kitchen screen, table reservations) —
   * see `PlanFeatureGate`. */
  orderChannels?: OrderChannel[];
  /** whether the current plan includes statistics/analytics — a combined
   * business-type + plan flag the backend computes server-side, read
   * directly rather than cross-referencing a separate plan object. Absent
   * on an older read means unknown, treated as not included. */
  hasStatistics?: boolean;
  /** an owner-level choice, not a plan entitlement — when on, every new
   * order (platform or dashboard-created) becomes a real `Invoice` the
   * moment it's placed, with the usual paid/unpaid/debt tracking. When off
   * (the default — right for most restaurants that just want a printed
   * receipt and nothing more), orders never touch the invoicing system at
   * all; printing one shows a plain receipt instead. Toggled from
   * `/dashboard/settings`. */
  invoicingEnabled?: boolean;
  /**
   * Opening hours, index 0 = Sunday. `null` for a day the place is shut.
   * Omitted entirely means the owner has not published hours — a different
   * thing from being closed, and shown differently.
   */
  openingHours?: (DayHours | null)[];
  /** Sham Cash transfer QR, shown to the customer at checkout. Empty/absent
   * means the business has not set one up. */
  paymentQrCode?: string;
  /** Sham Cash transfer code, shown alongside (or instead of) the QR for a
   * customer who'd rather paste it into the app than scan an image.
   * Empty/absent means the business has not set one up. */
  paymentCode?: string;
  /** flat delivery charge added to the cart total for delivery orders.
   * `0`/`null`/absent all mean delivery is free. */
  deliveryFee?: number | null;
  /** true once the owner has explicitly saved a delivery fee at least once
   * (even 0/free) — distinct from `deliveryFee` being `0`/absent because
   * it was simply never touched. Delivery can't be enabled in
   * `fulfillmentModes` until this is true. */
  deliveryFeeConfigured?: boolean;
  /**
   * Which of dine-in/pickup/delivery this business offers, owner-
   * configurable. Absent/`null` means "use the type-based default" —
   * `getSupportedFulfillment` falls back to that for a business that has
   * never touched this setting, so this field is safe to treat as optional
   * everywhere it's read.
   */
  fulfillmentModes?: FulfillmentMode[];
  /**
   * Other physical locations of this business, for the storefront's branch
   * switcher. Only populated by the public storefront endpoints (never
   * missing there — `[]` means genuinely no other branches); absent
   * entirely from owner-facing shapes like `/me/business`, which still use
   * the authenticated `/branches?businessId=` read instead.
   */
  branches?: PublicBranch[];
  /**
   * The structured business sub-type id (from `getBusinessSubTypes`) —
   * present on the owner's own `/me/restaurant`/`/me/store` read (the
   * backend spreads the raw entity, which carries this FK column).
   */
  subTypeId?: string;
  /**
   * The same sub-type, resolved to `{id, name}` — what the public
   * storefront endpoints send (owner-facing `/me/*` reads carry it too, via
   * the same spread). This is the business's real "type" to display
   * (e.g. "مطعم إيطالي"), in place of the `cuisine`/`category` free-text
   * fallbacks below. `null`/absent means the business never picked one.
   */
  subType?: { id: string; name: string } | null;
  /** how many orders this business has received through the plain
   * "order via WhatsApp" button (never the real order-placement endpoint,
   * so this is the only count the admin side has for those) — admin-only,
   * absent on every owner-facing read. */
  whatsappOrdersCount?: number;
}

export interface DayHours {
  opens: string;
  closes: string;
}

export interface Restaurant extends Business {
  cuisine: LocalizedText;
}

/** E-commerce storefront (clothing, electronics, gifts…) */
export interface Store extends Business {
  category: LocalizedText;
}

/**
 * `GET /restaurants/:slug` and `GET /menu/:slug` return a store's own
 * record too when its slug is looked up there — the backend doesn't filter
 * by type on those routes, it just returns whatever business matches the
 * slug (confirmed live: a store's slug 200s on `/restaurants/:slug` with
 * the exact same payload `/stores/:slug` returns). A caller that tries the
 * restaurant endpoint first and trusts any success as "this is a
 * restaurant" misclassifies every store whose slug happens to resolve
 * there first — wrong CTA label/icon, wrong "about" heading, etc.
 *
 * `category.en` is the one field the backend sets correctly regardless of
 * which endpoint returned the record (`"Restaurant"` vs `"Store"`), so it's
 * what callers check instead of trusting the endpoint's shape. Deliberately
 * not a presence check — `category`/`cuisine` both ride along on every
 * business record either way, which is its own trap (see the `typeLabel`
 * note in `business-details-grid.tsx`).
 */
export function isActuallyStore(business: Business): boolean {
  return (
    (business as unknown as { category?: LocalizedText }).category?.en === "Store"
  );
}

/** How the customer will receive their order. Restaurants support all
 * three; stores never offer dine-in (see `getSupportedFulfillment`). */
export type FulfillmentMode = "dineIn" | "pickup" | "delivery";

/**
 * How an order can be placed, which the business's plan decides: straight
 * through the platform, handed off to WhatsApp, or both. A business with only
 * one enabled shows one button, not a disabled second one.
 */
export type OrderChannel = "platform" | "whatsapp";

export interface MenuCategory {
  id: string;
  restaurantId: string;
  name: LocalizedText;
  sortOrder: number;
  /** optional — a category with none shown as plain text everywhere it
   * appears, same as before this field existed */
  imageUrl?: string;
}

export interface StoreCategory {
  id: string;
  storeId: string;
  name: LocalizedText;
  sortOrder: number;
  /** optional — a category with none shown as plain text everywhere it
   * appears, same as before this field existed */
  imageUrl?: string;
}

export type DishBadge = "popular" | "new" | "chefSpecial";
export type CurrencyCode = "SYP" | "USD";

/**
 * "customAmount" is a different kind of group entirely — there's nothing to
 * pick from a list. It's one input: the customer types the final amount they
 * want to pay for the item (e.g. a kilo of loose shawarma normally priced
 * 1000, but sold for whatever weight the customer actually wants — 700,
 * 1200, ...). It still prices exactly like "single" (the typed amount
 * replaces the base price rather than adding to it), it just has no
 * predefined `options` for the group to carry — see `CatalogOptionGroup`.
 */
export type OptionSelectionType = "single" | "multiple" | "customAmount";

/**
 * The backend stores only `id` and `priceDelta` per option — no separate
 * display name. `id` is free text the owner types when creating the group
 * (e.g. "صغير", "large"), and doubles as the label shown to a customer;
 * it only has to be unique within its own group.
 *
 * `priceDelta` is always what the order's price math (backend and
 * `dish-modal.tsx` alike) adds to the item's base price unconditionally —
 * that part never changes. What it *means* to the owner depends on the
 * parent group's `selectionType`: in a "single" group (e.g. size) the
 * dashboard editor shows/accepts each option's own final price and
 * silently converts it to/from this delta, since only one such option can
 * ever be picked; in a "multiple" group (add-ons) it's edited as the plain
 * additive amount, because several can stack.
 */
export interface CatalogOption {
  id: string;
  priceDelta: number;
}

/**
 * A group of related choices on a catalog item — "single" renders as an
 * exclusive pick (e.g. Size: Regular/Large, only one at a time), "multiple"
 * as independent add-ons (e.g. extra toppings, several at once).
 */
/** Same as `CatalogOption`: `id` is free text the owner chose (e.g. "المقاس",
 * "extras") and is the group's own label — there is no separate name field.
 * A "customAmount" group's `options` is always empty — there's nothing to
 * predefine, the customer's typed amount becomes the pick at order time. */
export interface CatalogOptionGroup {
  id: string;
  selectionType: OptionSelectionType;
  required: boolean;
  options: CatalogOption[];
}

/**
 * Shared sellable-item shape: a dish on a menu or a product in a store.
 * The public storefront UI (cards, modal, cart, WhatsApp order) renders
 * this shape regardless of the business type behind it.
 */
export interface CatalogItem {
  id: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  price: number;
  currency?: CurrencyCode;
  imageUrl: string;
  /** extra gallery photos for the item modal; falls back to [imageUrl] */
  images?: string[];
  /** dish ingredients — or product specs/features for stores */
  ingredients?: LocalizedText[];
  optionGroups?: CatalogOptionGroup[];
  isAvailable: boolean;
  badge?: DishBadge;
  sortOrder: number;
  /** hides the +/- quantity stepper everywhere this item appears and locks
   * every add to a fresh, always-separate 1x line — for an item whose real
   * "quantity" is already expressed through a "customAmount" option (so a
   * quantity multiplier on top would double-count it), or any item the
   * owner otherwise wants sold strictly one at a time. Independent of
   * whether the item actually has a "customAmount" group. */
  quantityLocked?: boolean;
  /** times this item's detail view was opened by a customer — shown
   * directly on the dashboard menu list, not only inside the per-item
   * stats modal. Optional until the backend adds it to `GET /me/menu`
   * (and the store equivalent); see update.md. */
  viewCount?: number;
}

export interface MenuItem extends CatalogItem {
  restaurantId: string;
}

export interface StoreProduct extends CatalogItem {
  storeId: string;
}

/** How an offer is flagged on the storefront; the copy lives in the dictionary. */
export type OfferBadge = "limited" | "bestValue" | "new";

/**
 * A promotional bundle a business publishes — a meal deal on a restaurant's
 * menu, a product bundle in a store. The same shape serves both, exactly as
 * `CatalogItem` does, so the storefront renders one component either way.
 *
 * Both prices are absolute rather than a percentage: the discount is derived
 * for display (see `offerDiscount`), never stored, so the two can never
 * disagree about what the customer actually pays.
 */
export interface Offer {
  id: string;
  /** the restaurant or store publishing it */
  businessId: string;
  name: LocalizedText;
  description: LocalizedText;
  /** cover first; the modal shows the rest as a gallery */
  images: string[];
  /** what the bundle contains — dishes for a menu, products for a store */
  includes: LocalizedText[];
  /** what the same items cost bought separately, shown struck through */
  originalPrice: number;
  currency?: CurrencyCode;
  /** what the customer pays for the bundle */
  price: number;
  /** ISO date the offer opens */
  startsAt: string;
  /** ISO date it closes; omitted means it runs until the owner stops it */
  endsAt?: string;
  /** the owner's on/off switch — an expired offer is a different thing */
  isActive: boolean;
  badge?: OfferBadge;
  sortOrder: number;
}

export interface Review {
  id: string;
  restaurantId: string;
  author: string;
  rating: number;
  comment: LocalizedText;
  date: string;
}

export interface Agent {
  id: string;
  name: LocalizedText;
  photoUrl: string;
  bio: LocalizedText;
  governorateId: string;
  /** the regions this agent covers within `governorateId` — one or two,
   * never from a different governorate */
  regionIds: string[];
  phone: string;
  whatsapp: string;
  instagram?: string;
  facebook?: string;
  restaurantsCount: number;
  status: SubscriptionStatus;
  referralCode: string;
  commissionRate: number;
}

/**
 * The real backend state machine (see update-backend-orders.md §2) — a
 * pending order only ever moves one step to the right, or sideways into
 * `cancelled`; `delivered` can additionally become `refunded`.
 * `delivered`/`cancelled`/`refunded` are terminal, no further transition.
 */
export type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready"
  | "delivered"
  | "cancelled"
  | "refunded";

export interface OrderLine {
  itemId: string;
  name: LocalizedText;
  quantity: number;
  price: number;
  /** The options the customer picked for this line (e.g. "Large", "Red"),
   * exactly as `GET /orders/:id` names the field. `null`/absent means none
   * were picked (or the item has no option groups). */
  selectedOptions?: { id: string; priceDelta: number }[] | null;
  /** a note on this one line only ("بدون بصل") — distinct from `Order.notes`,
   * which is one note for the whole order. Not live on the backend yet, see
   * update-backend-orders.md §2. */
  notes?: string;
}

export interface BusinessSubscriptionSummary {
  id: string;
  planId: string;
  planName: string;
  billingCycle: "monthly" | "yearly";
  status: "active" | "expired" | "cancelled" | "pending";
  currency: CurrencyCode;
  amountPaid: number;
  startDate: string;
  endDate: string;
  daysRemaining: number;
  payment?: {
    status: "paid" | "pending" | "cancelled";
    isFree: boolean;
    amount: number;
    currency: CurrencyCode;
    paidAt: string | null;
  };
}

export interface Order {
  id: string;
  /** the backend derives this from the order id ("C161A8CB"), so it is a
   * label rather than an integer — display-only, never sorted numerically */
  number: number | string;
  restaurantId: string;
  tableNumber?: number;
  customerName?: string;
  lines: OrderLine[];
  notes?: string;
  total: number;
  /** currency the backend billed this order in; absent on older rows */
  currency?: CurrencyCode;
  status: OrderStatus;
  createdAt: string;
  /** how the order is meant to reach the customer — absent on an older
   * dine-in-only order. Not live on the backend yet, see
   * update-backend-orders.md §2. */
  fulfillmentMode?: FulfillmentMode;
  /** only meaningful when `fulfillmentMode` is "delivery" — already folded
   * into `total`, kept separate so it can be shown as its own line */
  deliveryFee?: number;
  /** only meaningful when `fulfillmentMode` is "delivery" */
  deliveryAddress?: string;
  /** only meaningful when `fulfillmentMode` is "delivery". Not live on the
   * backend yet, see update-backend-orders.md's Phase 2 section. */
  driverId?: string;
  /** defaults to "unassigned" when `driverId` is absent — see
   * `DeliveryStatus`. Not live on the backend yet. */
  deliveryStatus?: DeliveryStatus;
  /** set once this order has a real invoice — only meaningful when the
   * business has `invoicingEnabled`. Read directly if the backend sends it;
   * otherwise resolved by matching `Invoice.orderId` client-side (see
   * `resolveOrderInvoiceId` in restaurant-dashboard/services.ts). Absent
   * means no invoice exists for this order (e.g. invoicing is off, so it
   * only ever gets a plain print receipt). */
  invoiceId?: string;
  /** who/what created the order — a guest through the public storefront
   * cart, or the business itself from the dashboard's own "new order"
   * dialog (a phone-in or walk-in order). Absent means an older order
   * predating this field, treated as a platform order. Not live on the
   * backend yet, see update-backend-orders.md. */
  source?: "platform" | "dashboard";
}

/**
 * An order placed through the plain "order via WhatsApp" button rather than
 * the real order-placement endpoint — logged separately (see update.md)
 * since that path never touches a real catalog item id (an offer bundle has
 * none), so these items are plain text, not `OrderLine`s with an `itemId`.
 */
export interface WhatsAppOrderItem {
  name: string;
  quantity: number;
  unitPrice: number;
  options?: { name: string; priceDelta: number }[];
}

export interface WhatsAppOrder {
  id: string;
  businessId: string;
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
  items: WhatsAppOrderItem[];
  /** only present for a delivery order with a non-zero fee — already
   * folded into `total`, kept separate too so it can be shown as its own
   * line before the total */
  deliveryFee?: number;
  total: number;
  currency: "SYP" | "USD";
  createdAt: string;
}

export type TableShape = "square" | "round";

export interface DiningTable {
  id: string;
  number: number;
  shape: TableShape;
  seats: number;
  isOccupied: boolean;
  waiterId?: string;
  /** position on the interactive hall canvas, in % */
  x: number;
  y: number;
  /**
   * A timed reservation for this table — independent of `isOccupied` (a
   * table can be reserved for a later slot while currently free, or
   * occupied by walk-ins with no reservation at all). Not live on the
   * backend yet, see update-backend-orders.md's Phase 2 section. Read as
   * released once `reservedUntil` is in the past — see
   * `isReservationActive` in `use-tables.ts` — rather than waiting on a
   * scheduled job to flip it back.
   */
  reservedFrom?: string;
  reservedUntil?: string;
  reservedByName?: string;
  reservedByPhone?: string;
}

export interface Waiter {
  id: string;
  name: string;
}

/**
 * A delivery driver on this business's own staff — a separate concept from
 * `Waiter` (no table-serving role) and not live on the backend yet, see
 * update-backend-orders.md's Phase 2 section. Deliberately minimal (same
 * shape as `Waiter`) until the backend settles on a real `STAFF`-flagged
 * account for this.
 */
export interface Driver {
  id: string;
  name: string;
  phone?: string;
}

/** How far a delivery order's hand-off to a driver has gotten — independent
 * of the order's own `status` (prep can finish while delivery hasn't even
 * started). `unassigned` is the implicit default when `Order.driverId` is
 * absent. */
export type DeliveryStatus = "unassigned" | "assigned" | "outForDelivery" | "delivered";

export interface Transaction {
  id: string;
  date: string;
  restaurantName: LocalizedText;
  type: "commission" | "payout";
  amount: number;
}

/** `GET /agents/me/dues` — one subscription this agent referred, and what
 * the agent owes the platform for it. */
export interface AgentDuesSubscription {
  subscriptionId: string;
  businessId?: string;
  businessName: string;
  planName: string;
  /** which cycle this subscription actually billed on — the agent's cut is
   * the yearly agent price for a yearly subscription, not the monthly one
   * scaled up, so this is what the amount owed is actually computed from */
  billingCycle?: "monthly" | "yearly";
  startDate?: string;
  endDate?: string;
  /** what the business itself paid for this period, in `currency` */
  businessAmountPaid?: number;
  /** exact, never rounded — e.g. `10.5` is a real amount, not a display bug */
  amountOwed: number;
  currency: CurrencyCode;
  paymentStatus: "pending" | "collected";
  collectedAt: string | null;
}

/** `GET /agents/me/dues` — the agent's full dues summary. */
export interface AgentDuesSummary {
  totalBusinesses: number;
  /** keyed by currency code, e.g. `{ SYP: 126000 }` — never summed across
   * currencies on this side */
  totalOwedByCurrency: Record<string, number>;
  subscriptions: AgentDuesSubscription[];
}

export interface AnalyticsPoint {
  label: string;
  value: number;
}

export interface RestaurantAnalytics {
  todayOrders: number;
  todayRevenue: number;
  menuViews: number;
  avgOrderValue: number;
  revenueByMonth: AnalyticsPoint[];
  visitsByDay: AnalyticsPoint[];
  salesByCategory: AnalyticsPoint[];
  bestSeller: MenuItem;
}

// ---------------------------------------------------------------------------
// Statistics & analytics (`/statistics/*`) — gated behind the business's own
// plan (`plan.hasStatistics`); every read below can come back 403 for a
// business on a plan that doesn't include it.
// ---------------------------------------------------------------------------

export interface TopSoldItem {
  itemId: string;
  name: string;
  totalQuantity: number;
}

/** `GET /statistics/business` — headline numbers for a date range. */
export interface BusinessStatistics {
  visitCount: number;
  orderCount: number;
  revenue: number;
  topItems: TopSoldItem[];
}

export interface OverviewCartItemStat {
  itemId: string;
  name: string;
  cartAddCount: number;
}

/** `GET /statistics/overview` — this calendar month, for the dashboard home. */
export interface OverviewStats {
  mostAddedToCart: OverviewCartItemStat | null;
  mostViewedWithoutPurchase:
    | { itemId: string; name: string; viewCount: number }
    | null;
  /** null only when there is no active subscription at all */
  daysUntilSubscriptionExpiry: number | null;
  leastAddedToCart: (OverviewCartItemStat & { tip: string }) | null;
}

/** `GET /statistics/best-selling` — up to 10 rows, by quantitySold desc. */
export interface BestSellingItem {
  itemId: string;
  name: string;
  imageUrl: string;
  isAvailable: boolean;
  cartAddCount: number;
  quantitySold: number;
  revenue: number;
  /** currency `revenue` is denominated in, when the backend sends it */
  currency?: CurrencyCode;
}

export interface CategoryViewStat {
  categoryId: string;
  name: string;
  viewCount: number;
  /** rounded share of total category views, 0–100 */
  percentage: number;
}

/** `GET /statistics/categories` — all-time. */
export interface CategoriesAnalytics {
  mostVisited: { categoryId: string; name: string } | null;
  leastActive: { categoryId: string; name: string } | null;
  breakdown: CategoryViewStat[];
}

/** `GET /statistics/peak-times` — all-time, scored by cart-add events only. */
export interface PeakTimesStats {
  topHourSlots: { hourRange: string; cartAddCount: number }[];
  bestDayOfWeek: { dayAr: string; cartAddCount: number } | null;
  bestMonth: { label: string; cartAddCount: number } | null;
}

/**
 * `GET /statistics/items/:id` — one product's own performance, for the
 * per-item stats modal in the dashboard. Not yet implemented by the backend;
 * see the API spec handed to the backend team alongside this type.
 */
export interface ItemStatistics {
  itemId: string;
  /** times the item's detail view/modal was opened by a customer */
  viewCount: number;
  /** times the item was added to a cart (re-adds count again) */
  cartAddCount: number;
  /** units sold across completed orders */
  quantitySold: number;
  /** revenue from this item across completed orders, in the item's currency */
  revenue: number;
  /** times a customer favourited the item, if favourites are enabled */
  favoriteCount: number;
  /** cartAddCount that actually became an order, 0–100 */
  conversionRate: number;
  /** the window these numbers cover */
  period: { from: string; to: string };
}

/** `GET /statistics/live-activity` — a rough, explicitly approximate count. */
export interface LiveActivityStats {
  activeCount: number;
  windowMinutes: number;
  isApproximate: boolean;
}

/** `GET /statistics/insights` — ready-to-show smart-alert lines. */
export interface BusinessInsight {
  icon: "calendar" | "lightbulb";
  textAr: string;
}

/** What a notification is about — drives which icon it gets and where it
 * links to; the message text itself is sent ready-made by the backend. */
export type NotificationType =
  | "new_user_registered"
  | "new_registration_request"
  | "new_subscription_request"
  | "agent_referral_used"
  | "agent_dues_settled"
  | "subscription_activated"
  | "subscription_renewed"
  | "subscription_expiring"
  | "subscription_expired"
  | "account_disabled"
  /** a new order was placed on the signed-in business — not live on the
   * backend yet, see update-backend-orders.md §2 */
  | "new_order"
  /** an order's status changed (e.g. the kitchen marked it ready) — not live
   * on the backend yet, see update-backend-orders.md §2 */
  | "order_status_changed";

/**
 * A persistent customer record for one business (`POST/GET /customers`) —
 * only exists once an owner explicitly creates one or issues an invoice
 * linked by `customerId`/`customerPhone`. A plain order's free-text
 * `customerName` never creates one of these on its own.
 */
export interface Customer {
  id: string;
  businessId: string;
  name: string;
  /** required only once a debt is opened; unique per business */
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

export type InvoicePaymentStatus = "unpaid" | "partially_paid" | "paid";

/** One frozen line on an issued invoice — a copy of the order's line at
 * issue time, not a live reference. */
export interface InvoiceLine {
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

/** `POST /invoices/:id/payments` response row, and the `payments` array on
 * `GET /invoices/:id` — one entry per payment, append-only. */
export interface InvoicePayment {
  id: string;
  invoiceId: string;
  amount: number;
  paidAt: string;
}

/**
 * `POST /invoices`, `GET /invoices`, `GET /invoices/:id` — one per order,
 * 1:1. `remaining` is always server-computed (`totalAmount - amountPaid`),
 * never written directly by this side.
 */
export interface Invoice {
  id: string;
  number: number;
  businessId: string;
  orderId: string;
  customerId?: string | null;
  lines: InvoiceLine[];
  totalAmount: number;
  amountPaid: number;
  remaining: number;
  currency: CurrencyCode;
  paymentStatus: InvoicePaymentStatus;
  /** free text, e.g. "cash" */
  paymentMethod?: string;
  businessName: string;
  businessAddress?: string;
  customerName?: string;
  customerPhone?: string;
  issuedAt: string;
  updatedAt: string;
  /** only present on `GET /invoices/:id` */
  payments?: InvoicePayment[];
}

/** `GET /notifications` — a real, server-stored notice for the signed-in
 * user (whichever role); `message` arrives as one finished sentence, not a
 * template the frontend fills in. */
export interface AppNotification {
  id: string;
  userId: string;
  businessId: string | null;
  type: NotificationType;
  message: string;
  subscriptionId: string | null;
  /** a related record's id for types that link somewhere specific, e.g. the
   * registration request behind `new_registration_request` */
  referenceId: string | null;
  isRead: boolean;
  createdAt: string;
}

/** Roles the console can list and act on. Mirrors the auth store's UserRole. */
export type PlatformRole = "user" | "owner" | "agent" | "waiter" | "admin";

export interface PlatformUser {
  id: string;
  name: string;
  phone: string;
  role: PlatformRole;
  governorateId?: string;
  joinedAt: string;
  status: "active" | "banned";
}

/** A subscription tier the platform sells. */
/**
 * A subscription tier, with every price already computed server-side —
 * the yearly price (discounted — "two months free" for committing to a
 * year), the agent's own cost on both billing cycles (30% off), and the
 * savings figures shown alongside them. The frontend only ever displays
 * these fields; it never multiplies/discounts a price itself, so admin
 * and agent screens can't drift from whatever the backend decided.
 */
export interface Plan {
  id: string;
  name: LocalizedText;
  /** which currency every price field on this plan is denominated in —
   * chosen once, at creation, for the whole plan */
  currency: CurrencyCode;
  /** the one price an admin actually sets when creating a plan — in
   * `currency`, per month */
  priceMonthly: number;
  /** backend-computed from the monthly price and the yearly-discount
   * policy (currently: 10 months' worth for a full year) */
  priceYearly: number;
  /** `priceMonthly * 12` — the "before discount" reference price shown
   * struck through next to `priceYearly`, computed and returned as its
   * own field so the frontend never has to multiply it out itself */
  yearlyOriginalPrice: number;
  /** how many months' worth the yearly price waives, e.g. 2 — a display
   * fact, not something the frontend derives from the two prices */
  yearlySavingsMonths: number;
  /** the SYP amount `priceMonthly * 12 - priceYearly` works out to —
   * computed and returned as-is */
  yearlySavingsAmount: number;
  /** `priceYearly / 12` — the discounted "per month, billed annually" rate
   * shown under the yearly price (optional: a page simply hides that line
   * until the backend adds this field) */
  yearlyPricePerMonth?: number;
  /** what an agent pays for this plan — `priceMonthly`/`priceYearly`
   * after the agent discount (see `agentDiscountPercent`) */
  agentPriceMonthly: number;
  agentPriceYearly: number;
  /** the SYP amount `priceYearly - agentPriceYearly` works out to */
  agentYearlySavingsAmount: number;
  /** `agentPriceYearly / 12` — the agent's own "per month, billed
   * annually" rate, same optionality as `yearlyPricePerMonth` */
  agentYearlyPricePerMonth?: number;
  /** the discount rate applied to get the agent prices above, e.g. 30
   * (meaning 30%) — shown as "X% off" without the frontend computing it
   * from the two price pairs */
  agentDiscountPercent: number;
  features: LocalizedText[];
  /** how many businesses are on it right now */
  subscriberCount: number;
  isPopular?: boolean;
  /** derived server-side from `priceMonthly === 0` — not a separate toggle
   * an admin sets by hand */
  isFree?: boolean;
}
