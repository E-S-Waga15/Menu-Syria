import type {
  ComponentProps,
  ComponentType,
  ReactNode,
  SVGProps,
} from "react";

import { cn } from "@/lib/utils";

/**
 * The console's visual vocabulary, in one place.
 *
 * Flat by rule: surfaces are separated by a hairline border and a tonal step,
 * never by a shadow, glow or ring. Colour comes from the theme tokens (berry,
 * success, zest, destructive) so light and dark stay in step — no hex values
 * written by hand in a screen.
 *
 * Every screen composes these instead of re-spelling
 * `rounded-2xl border border-border/60 bg-card …`, so a spacing or radius
 * decision is made once and applies to the whole console.
 */

type IconType = ComponentType<SVGProps<SVGSVGElement>>;

export type AdminTone =
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "neutral";

const TONE_SOFT: Record<AdminTone, string> = {
  primary: "bg-berry-soft text-berry-soft-foreground",
  success: "bg-success/10 text-success",
  warning: "bg-zest-soft text-zest-soft-foreground",
  danger: "bg-destructive/10 text-destructive",
  info: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  neutral: "bg-muted text-muted-foreground",
};

/** the one button recipe the console's cards use: pill, comfortable height */
export const ADMIN_BUTTON = "h-9 rounded-full px-4 text-sm font-semibold";

/**
 * A flat surface. `interactive` is for a card that is itself a link or
 * button: it answers the pointer with a tonal change only — nothing lifts,
 * glows or moves.
 */
export function AdminCard({
  className,
  padding = "md",
  interactive = false,
  ...props
}: ComponentProps<"div"> & {
  padding?: "none" | "sm" | "md" | "lg";
  interactive?: boolean;
}) {
  return (
    <div
      data-slot="admin-card"
      className={cn(
        "rounded-2xl border border-border/70 bg-card text-card-foreground",
        padding === "sm" && "p-4",
        padding === "md" && "p-5",
        padding === "lg" && "p-5 md:p-6",
        interactive &&
          "transition-colors duration-200 hover:border-border hover:bg-accent/40",
        className,
      )}
      {...props}
    />
  );
}

/** Title row of a card: optional icon tile, title, description, and an action. */
export function AdminCardHeader({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: IconType;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      {icon && <AdminIconTile icon={icon} size="sm" />}
      <div className="min-w-0 flex-1">
        <h2 className="font-heading text-base leading-snug font-bold">
          {title}
        </h2>
        {description && (
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

/** A footer strip for a card's actions, divided from the body by a hairline. */
export function AdminCardActions({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 border-t border-border/60 pt-4",
        className,
      )}
      {...props}
    />
  );
}

/** A soft rounded square holding one icon — the console's only icon chrome. */
export function AdminIconTile({
  icon: Icon,
  tone = "primary",
  size = "md",
  className,
}: {
  icon: IconType;
  tone?: AdminTone;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center",
        size === "sm" && "size-9 rounded-xl [&_svg]:size-4",
        size === "md" && "size-11 rounded-xl [&_svg]:size-5",
        size === "lg" && "size-14 rounded-2xl [&_svg]:size-6",
        TONE_SOFT[tone],
        className,
      )}
    >
      <Icon />
    </span>
  );
}

/** A circular initial/avatar chip, tinted from the theme rather than a hex. */
export function AdminInitial({
  children,
  tone = "primary",
  className,
}: {
  children: ReactNode;
  tone?: AdminTone;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-12 shrink-0 items-center justify-center rounded-full font-heading text-base font-bold",
        TONE_SOFT[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A status pill. One shape and one height everywhere a status is shown. */
export function AdminStatusBadge({
  tone = "neutral",
  icon: Icon,
  className,
  children,
}: {
  tone?: AdminTone;
  icon?: IconType;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap",
        TONE_SOFT[tone],
        className,
      )}
    >
      {Icon && <Icon className="size-3.5" />}
      {children}
    </span>
  );
}

/**
 * A labelled fact in a tinted tile — phone, date, region, plan. Laid out in an
 * `AdminInfoGrid` so a card's details read as a tidy grid instead of a ragged
 * line of icons.
 */
export function AdminInfoItem({
  icon: Icon,
  label,
  children,
  className,
}: {
  icon?: IconType;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl bg-surface-container-low px-3.5 py-3",
        className,
      )}
    >
      <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {Icon && <Icon className="size-3.5 shrink-0" />}
        <span className="truncate">{label}</span>
      </dt>
      <dd className="mt-1 truncate text-sm font-semibold">{children}</dd>
    </div>
  );
}

export function AdminInfoGrid({
  className,
  ...props
}: ComponentProps<"dl">) {
  return (
    <dl
      className={cn(
        "grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4",
        className,
      )}
      {...props}
    />
  );
}

/** A quoted block for free text (a request's notes) inside a card. */
export function AdminNote({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border/60 px-4 py-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm leading-relaxed">{children}</p>
    </div>
  );
}

/** What a list shows when there is nothing to list. */
export function AdminEmptyState({
  icon,
  title,
  description,
}: {
  icon?: IconType;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-14 text-center">
      {icon && <AdminIconTile icon={icon} tone="neutral" size="lg" />}
      <p className="text-sm font-semibold">{title}</p>
      {description && (
        <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
