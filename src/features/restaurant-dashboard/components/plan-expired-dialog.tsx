"use client";

import Link from "next/link";
import { useState } from "react";

import { useQuery } from "@tanstack/react-query";

import { CalendarX2, LifeBuoy, X } from "lucide-react";

import { WhatsAppIcon } from "@/components/shared/brand-icons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useHydratedSession } from "@/features/auth/use-hydrated-session";
import { getMyRestaurant } from "@/features/restaurant-dashboard/services";
import { useI18n } from "@/i18n/client";
import { queryKeys } from "@/lib/api/query-keys";
import { PLATFORM_WHATSAPP_URL } from "@/lib/platform-contact";

/** `+963 94 123 4567` → `https://wa.me/963941234567`, or undefined when empty. */
function whatsappUrl(raw: string | undefined | null): string | undefined {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits ? `https://wa.me/${digits}` : undefined;
}

/**
 * Shown right after an owner whose plan has expired signs in, and on every
 * fresh load of the dashboard until the plan is renewed. Closing it only
 * hides it for this visit — the product pages keep their own lock either way.
 *
 * A business onboarded through an agent is sent straight to that agent's
 * WhatsApp; any other goes to the platform's. The support page — which shows
 * the agent's details or the platform's, whichever applies — is one click away.
 */
export function PlanExpiredDialog() {
  const { t, lang } = useI18n();
  const { session, hydrated } = useHydratedSession();
  const [dismissed, setDismissed] = useState(false);

  const { data: restaurant } = useQuery({
    queryKey: queryKeys.me.business,
    queryFn: getMyRestaurant,
    enabled: hydrated && !!session,
  });

  if (restaurant?.status !== "expired") return null;

  const agent = restaurant.agent ?? null;
  const agentUrl = whatsappUrl(agent?.whatsapp);
  const contactUrl = agentUrl ?? PLATFORM_WHATSAPP_URL;
  const copy = t.planExpired;

  return (
    <Dialog open={!dismissed} onOpenChange={(open) => !open && setDismissed(true)}>
      <DialogContent className="sm:max-w-md">
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={copy.close}
          className="absolute top-3 end-3 flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <X className="size-4" />
        </button>

        <div className="space-y-5 pt-2 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <CalendarX2 className="size-7" />
          </span>
          <div className="space-y-2">
            <DialogTitle className="font-heading text-lg font-bold">
              {copy.dialogTitle}
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              {agent ? copy.dialogBodyAgent : copy.dialogBody}
            </DialogDescription>
          </div>

          <div className="flex flex-col gap-2">
            <a
              href={contactUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-bold text-white transition-colors hover:bg-[#1fb855] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
            >
              <WhatsAppIcon className="size-5" />
              {agentUrl ? copy.contactAgentWhatsapp : copy.contactWhatsapp}
            </a>
            <Link
              href={`/${lang}/dashboard/support`}
              onClick={() => setDismissed(true)}
              className="flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <LifeBuoy className="size-4" />
              {copy.supportPage}
            </Link>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
