import Image from "next/image";

import { Store } from "lucide-react";

import { WhatsAppIcon } from "@/components/shared/brand-icons";
import type { LocalizedText } from "@/lib/types";

export interface UnavailableBusinessCopy {
  publicTitle: string;
  publicBody: string;
  publicWhatsapp: string;
  publicNoContact: string;
}

/** `+963 94 123 4567` → `963941234567`, the only form wa.me accepts. */
function whatsappHref(raw: string | undefined): string | undefined {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits ? `https://wa.me/${digits}` : undefined;
}

/**
 * What a customer sees instead of the menu / details page of a business whose
 * plan has expired. Deliberately nothing but identity and the one way to reach
 * the business — no products, prices, address or gallery, which the API no
 * longer sends either.
 */
export function UnavailableBusiness({
  name,
  logoUrl,
  whatsapp,
  lang,
  copy,
}: {
  name: LocalizedText;
  logoUrl?: string;
  whatsapp?: string;
  lang: "ar" | "en";
  copy: UnavailableBusinessCopy;
}) {
  const href = whatsappHref(whatsapp);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <section
        aria-labelledby="unavailable-title"
        className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center"
      >
        {logoUrl ? (
          <Image
            unoptimized
            src={logoUrl}
            alt=""
            width={96}
            height={96}
            className="mx-auto size-20 rounded-3xl border border-border object-cover"
          />
        ) : (
          <span className="mx-auto flex size-20 items-center justify-center rounded-3xl bg-muted text-muted-foreground">
            <Store className="size-8" />
          </span>
        )}

        <p className="mt-4 font-heading text-base font-semibold text-muted-foreground">
          {name[lang] || name.ar}
        </p>
        <h1
          id="unavailable-title"
          className="mt-1 font-heading text-xl font-bold text-foreground"
        >
          {copy.publicTitle}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {href ? copy.publicBody : copy.publicNoContact}
        </p>

        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 text-sm font-bold text-white transition-colors hover:bg-[#1fb855] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
          >
            <WhatsAppIcon className="size-5" />
            {copy.publicWhatsapp}
          </a>
        )}
      </section>
    </main>
  );
}
