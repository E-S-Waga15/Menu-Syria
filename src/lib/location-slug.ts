import type { Governorate, Region } from "@/lib/types";

/**
 * Governorates/regions have no backend `slug`/`code` field — just a
 * bilingual `name`. A filter's own URL used to carry the raw id
 * (`governorateId=a6000000-...`), unreadable and meaningless to share.
 * This derives a readable value from the name itself (spaces → `-`) and
 * resolves it back against whichever list is already loaded — Syria's
 * governorate/region list is small and stable, so a name collision isn't a
 * real concern. The real id is still what every API call sends; this only
 * changes what the URL itself looks like.
 */
export function toLocationSlug(name: string): string {
  return name.trim().replace(/\s+/g, "-");
}

function matchesSlug(name: { ar: string; en: string }, slug: string): boolean {
  const normalized = slug.trim().toLowerCase();
  return (
    toLocationSlug(name.ar).toLowerCase() === normalized ||
    toLocationSlug(name.en).toLowerCase() === normalized
  );
}

export function governorateIdFromSlug(
  slug: string,
  governorates: Governorate[] | undefined,
): string {
  if (!slug) return "";
  return governorates?.find((g) => matchesSlug(g.name, slug))?.id ?? "";
}

export function regionIdFromSlug(
  slug: string,
  regions: Region[] | undefined,
): string {
  if (!slug) return "";
  return regions?.find((r) => matchesSlug(r.name, slug))?.id ?? "";
}

export function governorateSlugFromId(
  id: string,
  governorates: Governorate[] | undefined,
  lang: "ar" | "en",
): string {
  if (!id) return "";
  const g = governorates?.find((g) => g.id === id);
  return g ? toLocationSlug(g.name[lang]) : "";
}

export function regionSlugFromId(
  id: string,
  regions: Region[] | undefined,
  lang: "ar" | "en",
): string {
  if (!id) return "";
  const r = regions?.find((r) => r.id === id);
  return r ? toLocationSlug(r.name[lang]) : "";
}
