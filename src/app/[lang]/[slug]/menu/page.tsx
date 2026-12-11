import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { MenuScreen } from "@/features/public-menu/components/menu-screen";
import { UnavailableBusiness } from "@/features/public-menu/components/unavailable-business";
import { getPublicMenu } from "@/features/public-menu/services";
import { getPublicStoreCatalog } from "@/features/public-store/services";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { fmt } from "@/i18n/fmt";
import { JsonLd, restaurantJsonLd, storeJsonLd } from "@/lib/seo/json-ld";
import { alternatesFor, ogImageFor, SITE_URL } from "@/lib/seo/site";
import { isActuallyStore, type Business, type LocalizedText } from "@/lib/types";

/** The business's real structured type (e.g. "مطعم إيطالي") when the owner
 * picked one, in place of the legacy free-text cuisine/category fallback —
 * see the doc comment on `Business.subType`. */
function subtitleFor(business: Business, fallback: LocalizedText): LocalizedText {
  if (!business.subType) return fallback;
  return { ar: business.subType.name, en: business.subType.name };
}

/**
 * One catalog loader for a slug that could be either kind of business — tried
 * restaurant first since that is the larger of the two, falling back to the
 * store catalog. Slugs are unique across both, so at most one of these ever
 * resolves.
 */
async function getCatalog(slug: string) {
  const menu = await getPublicMenu(slug);
  // `/menu/:slug` isn't actually type-filtered on the backend, so a store's
  // slug 200s there too — reject that false positive before falling through
  // to the real store catalog lookup
  if (menu && !isActuallyStore(menu.restaurant)) {
    return { kind: "restaurant" as const, ...menu };
  }
  const catalog = await getPublicStoreCatalog(slug);
  if (catalog)
    return {
      kind: "store" as const,
      business: catalog.store,
      categories: catalog.categories,
      items: catalog.products,
      governorateName: catalog.governorateName,
      regionName: catalog.regionName,
      unavailable: catalog.unavailable,
    };
  return undefined;
}

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/[slug]/menu">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const [catalog, t] = await Promise.all([getCatalog(slug), getDictionary(lang)]);
  const business = catalog?.kind === "restaurant" ? catalog.restaurant : catalog?.business;
  if (!business || !catalog) return {};
  const title = `${business.name[lang]} | ${t.common.brand}`;
  // an expired plan has no menu to index or unfurl
  if (catalog.unavailable) {
    return { title, robots: { index: false, follow: false } };
  }
  // location, then type, then the business's own description — what a
  // share link's auto-unfurled preview card (WhatsApp and the like) shows
  // under the title
  const areaLabel = [catalog.governorateName[lang], catalog.regionName[lang]]
    .filter(Boolean)
    .join(lang === "ar" ? "، " : ", ");
  const description = [
    areaLabel,
    business.subType?.name && fmt(t.restaurant.metaSpecializesIn, { type: business.subType.name }),
    business.description[lang] &&
      fmt(t.restaurant.metaDescriptionPrefix, { description: business.description[lang] }),
  ]
    .filter(Boolean)
    .join("\n");
  return {
    title,
    description,
    alternates: alternatesFor(lang, `/${slug}/menu`),
    openGraph: {
      title,
      description,
      // the real logo, resized — an unprocessed upload can be several
      // megabytes, which crawlers (WhatsApp's especially) often just drop
      // instead of showing. A business with no logo gets the platform's own
      // brand mark instead of no image at all.
      images: business.logoUrl
        ? [{ url: ogImageFor(business.logoUrl) }]
        : [
            {
              url: `${SITE_URL}/icon.png`,
              width: 512,
              height: 512,
            },
          ],
    },
  };
}

export default async function PublicCatalogPage({
  params,
  searchParams,
}: PageProps<"/[lang]/[slug]/menu">) {
  const { lang, slug } = await params;
  const { t: tableParam } = await searchParams;
  if (!isLocale(lang)) notFound();

  const [catalog, t] = await Promise.all([getCatalog(slug), getDictionary(lang)]);
  if (!catalog) notFound();

  // storefront slugs are locale-less on purpose — see proxy.ts
  const pageUrl = `${SITE_URL}/${slug}/menu`;
  const business = catalog.kind === "restaurant" ? catalog.restaurant : catalog.business;

  if (catalog.unavailable) {
    return (
      <UnavailableBusiness
        name={business.name}
        logoUrl={business.logoUrl}
        whatsapp={business.whatsapp || business.phone}
        lang={lang}
        copy={t.planExpired}
      />
    );
  }

  return (
    <>
      <JsonLd
        data={
          catalog.kind === "restaurant"
            ? restaurantJsonLd(catalog.restaurant, lang, pageUrl)
            : storeJsonLd(catalog.business, lang, pageUrl)
        }
      />
      <MenuScreen
        business={business}
        subtitle={
          catalog.kind === "restaurant"
            ? subtitleFor(catalog.restaurant, catalog.restaurant.cuisine)
            : subtitleFor(catalog.business, catalog.business.category)
        }
        categories={catalog.categories}
        items={catalog.items}
        governorateName={catalog.governorateName}
        regionName={catalog.regionName}
        aboutHref={`/${slug}`}
        offersHref={`/${slug}/offers`}
        copy={catalog.kind === "restaurant" ? t.menu : t.storeFront}
        tableParam={
          catalog.kind === "restaurant" && typeof tableParam === "string"
            ? tableParam
            : undefined
        }
      />
    </>
  );
}
