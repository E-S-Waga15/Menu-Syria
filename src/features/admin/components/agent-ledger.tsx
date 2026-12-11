"use client";

import { DEFAULT_CURRENCY } from "@/lib/currency";
import { useState } from "react";

import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Percent,
  Phone,
  Trash2,
  Wallet,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { WhatsAppIcon, FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/shared/loading-spinner";
import { SafeImage } from "@/components/shared/safe-image";
import {
  deleteAdminAgent,
  getAdminAgentById,
  getAdminAgentLedger,
  updateAdminAgent,
} from "@/features/admin/services";
import { Price } from "@/components/shared/price";
import { StatCard } from "@/features/restaurant-dashboard/components/stat-card";
import { fmt, useI18n } from "@/i18n/client";
import { ApiError } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

export function AdminAgentLedger({ agentId }: { agentId: string }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [commissionRate, setCommissionRate] = useState("");
  const [savingRate, setSavingRate] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { data: agent, isPending } = useQuery({
    queryKey: queryKeys.agents.detail(agentId),
    queryFn: () => getAdminAgentById(agentId),
  });
  const { data: ledger } = useQuery({
    queryKey: queryKeys.agents.transactions(agentId),
    queryFn: () => getAdminAgentLedger(agentId),
  });

  if (isPending || !ledger) {
    return <LoadingSpinner />;
  }

  if (!agent) {
    return (
      <p className="py-16 text-center text-muted-foreground">
        {t.common.notFoundTitle}
      </p>
    );
  }

  const saveCommissionRate = async () => {
    const percentage = Number(commissionRate);
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
      return;
    }
    setSavingRate(true);
    try {
      const result = await updateAdminAgent(agent.id, {
        commissionRate: percentage / 100,
      });
      setCommissionRate("");
      toast.success(result.message ?? t.dashboard.settingsSaved);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.agents.detail(agentId),
      });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
    } finally {
      setSavingRate(false);
    }
  };

  const confirmDeleteAgent = async () => {
    setDeleting(true);
    try {
      const result = await deleteAdminAgent(agent.id);
      toast.success(result?.message ?? t.admin.accountDeleted);
      router.push(`/${lang}/admin/agents`);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
      setDeleting(false);
    }
  };

  const credit = ledger
    .filter((tx) => tx.amount > 0)
    .reduce((sum, tx) => sum + tx.amount, 0);
  const debit = ledger
    .filter((tx) => tx.amount < 0)
    .reduce((sum, tx) => sum + Math.abs(tx.amount), 0);
  const balance = credit - debit;

  return (
    <div className="space-y-6">
      {/* profile strip */}
      <section className="rounded-2xl border border-border/60 bg-card p-5">
        <div className="flex flex-wrap items-center gap-4">
          <SafeImage
            unoptimized
            src={agent.photoUrl}
            alt=""
            width={64}
            height={64}
            className="size-16 rounded-full object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl font-bold">
                {agent.name[lang]}
              </h1>
              <Badge
                className={
                  agent.status === "active"
                    ? "bg-success/10 text-success"
                    : "bg-destructive/10 text-destructive"
                }
              >
                {agent.status === "active"
                  ? t.admin.statusActive
                  : t.admin.statusBanned}
              </Badge>
            </div>
            <p
              className="mt-1 text-sm font-semibold text-muted-foreground"
              dir="ltr"
            >
              {agent.phone} · {agent.referralCode}
            </p>
          </div>
          <Badge className="bg-berry-soft text-berry-soft-foreground">
            {agent.restaurantsCount} {t.home.agentRestaurantsCount}
          </Badge>
          <Button
            variant="outline"
            className="border-[1.5px] border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setConfirmingDelete(true)}
          >
            <Trash2 className="size-4" />
            {t.admin.deleteAccount}
          </Button>
        </div>

        {agent.bio[lang] && (
          <p className="mt-4 border-t border-border/60 pt-4 text-sm leading-relaxed text-muted-foreground">
            {agent.bio[lang]}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-2 border-t border-border/60 pt-4">
          <a
            href={`tel:${agent.phone.replace(/\s/g, "")}`}
            className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <Phone className="size-4" />
            {t.restaurant.call}
          </a>
          <a
            href={`https://wa.me/${agent.whatsapp.replace(/[+\s]/g, "")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-full bg-[#25D366] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#1fb855]"
          >
            <WhatsAppIcon className="size-4" />
            {t.restaurant.chat}
          </a>
          {agent.facebook && (
            <a
              href={`https://facebook.com/${agent.facebook}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex size-9 items-center justify-center rounded-full bg-[#1877F2]/10 text-[#1462c4] transition-colors hover:bg-[#1877F2]/20 dark:text-[#6ba8f5]"
              aria-label={t.restaurant.facebook}
            >
              <FacebookIcon className="size-4" />
            </a>
          )}
          {agent.instagram && (
            <a
              href={`https://instagram.com/${agent.instagram}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex size-9 items-center justify-center rounded-full bg-gradient-to-r from-[#f9ce34]/15 via-[#ee2a7b]/15 to-[#6228d7]/15 text-[#c13584] transition-colors hover:from-[#f9ce34]/25 hover:via-[#ee2a7b]/25 hover:to-[#6228d7]/25"
              aria-label={t.restaurant.instagram}
            >
              <InstagramIcon className="size-4" />
            </a>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t.admin.credit}
          value={<Price amount={credit} currency={DEFAULT_CURRENCY} lang={lang} />}
          numeric={false}
          icon={ArrowUpCircle}
          accent="success"
        />
        <StatCard
          label={t.admin.debit}
          value={<Price amount={debit} currency={DEFAULT_CURRENCY} lang={lang} />}
          numeric={false}
          icon={ArrowDownCircle}
          accent="zest"
        />
        <StatCard
          label={t.admin.balance}
          value={<Price amount={balance} currency={DEFAULT_CURRENCY} lang={lang} />}
          numeric={false}
          icon={Wallet}
          accent="berry"
        />
        <StatCard
          label={t.admin.commissionRate}
          value={`${agent.commissionRate * 100}%`}
          icon={Percent}
          accent="info"
        />
      </div>

      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-border/60 bg-card p-5">
        <div className="min-w-48">
          <label className="text-sm font-semibold" htmlFor="commission-rate">
            {t.admin.commissionRate}
          </label>
          <input
            id="commission-rate"
            className="mt-2 h-10 w-full rounded-md border border-border bg-background px-3"
            inputMode="decimal"
            placeholder={`${agent.commissionRate * 100}`}
            value={commissionRate}
            onChange={(event) => setCommissionRate(event.target.value)}
          />
        </div>
        <Button onClick={() => void saveCommissionRate()} loading={savingRate}>
          {t.common.save}
        </Button>
      </section>

      {/* ledger */}
      <section className="space-y-3">
        <h2 className="font-heading text-lg font-semibold">
          {t.admin.agentLedger}
        </h2>
        <div className="space-y-2.5">
          {ledger.map((tx) => (
            <div
              key={tx.id}
              className="flex items-center justify-between gap-4 rounded-2xl border border-border/60 bg-card p-4"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {tx.restaurantName[lang]}
                </p>
                <p className="text-xs text-muted-foreground" dir="ltr">
                  {tx.date}
                </p>
              </div>
              <p
                className={cn(
                  "shrink-0 flex items-baseline gap-0.5 font-bold",
                  tx.amount >= 0 ? "text-success" : "text-destructive",
                )}
              >
                {tx.amount >= 0 ? "+" : "−"}
                <Price amount={Math.abs(tx.amount)} currency={DEFAULT_CURRENCY} lang={lang} />
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* payment timeline */}
      <section className="rounded-2xl border border-border/60 bg-card p-5">
        <h2 className="font-heading text-lg font-semibold">
          {t.admin.paymentTimeline}
        </h2>
        <ol className="mt-5 space-y-0 border-s-2 border-border ps-5">
          {ledger.map((tx) => (
            <li key={tx.id} className="relative pb-6 last:pb-0">
              <span
                className={cn(
                  "absolute -start-[1.65rem] top-1 size-3.5 rounded-full border-2 border-card",
                  tx.amount >= 0 ? "bg-success" : "bg-zest",
                )}
              />
              <Price
                amount={tx.amount}
                currency={DEFAULT_CURRENCY}
                lang={lang}
                className="text-sm font-bold"
              />
              <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                {tx.restaurantName[lang]} · <span dir="ltr">{tx.date}</span>
              </p>
            </li>
          ))}
        </ol>
      </section>

      <AlertDialog
        open={confirmingDelete}
        onOpenChange={(open) => !open && !deleting && setConfirmingDelete(open)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {fmt(t.admin.confirmDeleteTitle, { name: agent.name[lang] })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {fmt(t.admin.confirmDeleteBody, { name: agent.name[lang] })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleting}
              onClick={() => setConfirmingDelete(false)}
            >
              {t.common.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              loading={deleting}
              onClick={() => void confirmDeleteAgent()}
            >
              {t.admin.deleteAccount}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
