import type { Locale } from "@/i18n/config";

/** Canonical production origin — override per environment. */
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://menusyria.app";

/**
 * hreflang + canonical for a localized path.
 * `path` is the locale-less pathname, e.g. "/restaurants" or "".
 */
export function alternatesFor(lang: Locale, path: string) {
  return {
    canonical: `${SITE_URL}/${lang}${path}`,
    languages: {
      ar: `${SITE_URL}/ar${path}`,
      en: `${SITE_URL}/en${path}`,
      "x-default": `${SITE_URL}/ar${path}`,
    },
  };
}

/**
 * A business's own uploaded logo, routed through Next's image optimizer
 * before it's used as an `og:image` — the original upload can be several
 * megabytes (nothing compresses it on the way in), and link-preview
 * crawlers (WhatsApp's especially) are known to silently drop an og:image
 * past a few hundred KB rather than showing it. This is still the real
 * photo, just resized/recompressed the same way `next/image` already does
 * everywhere else on the site — not a generated placeholder.
 */
export function ogImageFor(logoUrl: string): string {
  // `w` must be one of next.config's `deviceSizes`/`imageSizes` — anything
  // else 400s on Vercel's optimizer, and a share-link crawler (WhatsApp's
  // especially) that hits a 400 shows no image at all, not even this
  // function's own no-logo fallback.
  return `${SITE_URL}/_next/image?url=${encodeURIComponent(logoUrl)}&w=1080&q=75`;
}
