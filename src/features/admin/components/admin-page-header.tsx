import type { ReactNode } from "react";

/**
 * One heading shape for every console page: what you are looking at, how many
 * of them, an optional line saying what the page is for, and the page's single
 * action opposite it.
 *
 * Shared rather than repeated so a new page cannot arrive with its own idea of
 * where the count or the action belongs.
 */
export function AdminPageHeader({
  title,
  description,
  count,
  action,
}: {
  title: string;
  description?: string;
  count?: number;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 font-heading text-xl font-bold md:text-2xl">
          {title}
          {count !== undefined && (
            <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
              {count}
            </span>
          )}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}
