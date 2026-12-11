"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  Clock3,
  CreditCard,
  MapPin,
  Phone,
  Store,
  User,
  UserCheck,
  X,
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
import { Button } from "@/components/ui/button";
import {
  ADMIN_BUTTON,
  AdminCard,
  AdminCardHeader,
  AdminIconTile,
  AdminInfoGrid,
  AdminInfoItem,
  AdminNote,
  AdminStatusBadge,
  type AdminTone,
} from "@/features/admin/components/admin-ui";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { SubscriptionApprovalDialog } from "@/features/admin/components/subscription-approval-dialog";
import {
  updateRegistrationRequestStatus,
  type RegistrationRequest,
} from "@/features/admin/services";
import { fmt, useI18n } from "@/i18n/client";
import { ApiError } from "@/lib/api/client";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const TYPE_ICON: Record<RegistrationRequest["type"], typeof Store> = {
  restaurant: Store,
  store: Building2,
  agent: User,
};

const STATUS_TONE: Record<RegistrationRequest["status"], AdminTone> = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
};

/**
 * One registration request in full — everything the list's card only has
 * room to summarize, plus the same approve/reject actions, for the admin who
 * clicked through wanting the whole picture before deciding.
 */
export function RegistrationRequestDetail({
  initialRequest,
}: {
  initialRequest: RegistrationRequest;
}) {
  const { t, lang, dir } = useI18n();
  const router = useRouter();
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const [request, setRequest] = useState(initialRequest);

  const [approving, setApproving] = useState(false);
  const [savingApprove, setSavingApprove] = useState(false);

  const [rejecting, setRejecting] = useState(false);
  const [savingReject, setSavingReject] = useState(false);

  const confirmApprove = async (input: {
    planId: string;
    durationType: "monthly" | "custom" | "yearly";
    durationMonths?: number;
    endDate?: string;
  }) => {
    setSavingApprove(true);
    try {
      const updated = await updateRegistrationRequestStatus(
        request.id,
        "approved",
        input.planId,
        input,
      );
      setRequest(updated);
      toast.success(
        (updated as { message?: string }).message ?? t.admin.requestApproved,
      );
      setApproving(false);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
    } finally {
      setSavingApprove(false);
    }
  };

  const confirmReject = async () => {
    setSavingReject(true);
    try {
      const updated = await updateRegistrationRequestStatus(
        request.id,
        "rejected",
      );
      setRequest(updated);
      toast.success(
        (updated as { message?: string }).message ?? t.admin.requestRejected,
      );
      setRejecting(false);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
    } finally {
      setSavingReject(false);
    }
  };

  const statusLabel =
    request.status === "approved"
      ? t.admin.requestStatusApproved
      : request.status === "rejected"
        ? t.admin.requestStatusRejected
        : t.admin.requestStatusPending;

  const typeWord =
    request.type === "restaurant"
      ? t.common.restaurantWord
      : request.type === "store"
        ? t.common.storeWord
        : t.common.agentWord;

  const canReview =
    request.status === "pending" ||
    (request.status === "approved" && !request.applicantUserId);

  const TypeIcon = TYPE_ICON[request.type] ?? User;

  const dateFmt = (iso: string, long = false) =>
    new Intl.DateTimeFormat(
      lang === "ar" ? "ar-SY" : "en-GB",
      long ? { day: "numeric", month: "long", year: "numeric" } : undefined,
    ).format(new Date(iso));

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t.admin.requestDetails}
        action={
          <Button
            variant="outline"
            className={ADMIN_BUTTON}
            onClick={() => router.push(`/${lang}/admin/registration-requests`)}
          >
            <BackIcon className="size-4" />
            {t.common.back}
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <AdminCard padding="lg" className="space-y-5">
            <div className="flex flex-wrap items-center gap-4">
              <AdminIconTile icon={TypeIcon} size="lg" />
              <div className="min-w-0 flex-1">
                <h2 className="font-heading text-xl font-bold">
                  {request.applicantName}
                </h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                  <span>{typeWord}</span>
                  <span aria-hidden>·</span>
                  <span className="flex items-center gap-1.5">
                    <Calendar className="size-3.5" />
                    {fmt(t.admin.submittedOn, {
                      date: dateFmt(request.createdAt, true),
                    })}
                  </span>
                </p>
              </div>
              <AdminStatusBadge
                tone={STATUS_TONE[request.status]}
                icon={request.status === "pending" ? Clock3 : undefined}
              >
                {statusLabel}
              </AdminStatusBadge>
            </div>

            {request.notes && (
              <AdminNote label={t.admin.infoNotes}>{request.notes}</AdminNote>
            )}
          </AdminCard>

          {(request.plan || request.subscriptionStartDate) && (
            <AdminCard padding="lg" className="space-y-4">
              <AdminCardHeader
                icon={CreditCard}
                title={t.admin.subscriptionSection}
              />
              <AdminInfoGrid className="lg:grid-cols-3">
                {request.plan && (
                  <AdminInfoItem label={t.agent.currentPlan}>
                    {request.plan.name}
                  </AdminInfoItem>
                )}
                {request.subscriptionStartDate && (
                  <AdminInfoItem label={t.agent.subscriptionStart}>
                    <span dir="ltr">
                      {dateFmt(request.subscriptionStartDate)}
                    </span>
                  </AdminInfoItem>
                )}
                {request.subscriptionEndDate && (
                  <AdminInfoItem label={t.agent.subscriptionEnd}>
                    <span dir="ltr">{dateFmt(request.subscriptionEndDate)}</span>
                  </AdminInfoItem>
                )}
              </AdminInfoGrid>
            </AdminCard>
          )}
        </div>

        <div className="space-y-6">
          <AdminCard padding="lg" className="space-y-4">
            <AdminCardHeader icon={Phone} title={t.admin.contactInfo} />
            <AdminInfoGrid className="lg:grid-cols-1">
              <AdminInfoItem icon={Phone} label={t.admin.infoPhone}>
                <a
                  href={`tel:${request.phone.replace(/\s/g, "")}`}
                  dir="ltr"
                  className="transition-colors hover:text-primary"
                >
                  {request.phone}
                </a>
              </AdminInfoItem>
              {request.district?.name && (
                <AdminInfoItem icon={MapPin} label={t.admin.infoRegion}>
                  {request.district.name}
                </AdminInfoItem>
              )}
              {request.agent?.name && (
                <AdminInfoItem icon={UserCheck} label={t.admin.infoAgent}>
                  {request.agent.name}
                </AdminInfoItem>
              )}
            </AdminInfoGrid>
          </AdminCard>

          {canReview && (
            <AdminCard padding="lg" className="space-y-3">
              <AdminCardHeader title={t.admin.requestActions} />
              <div className="flex flex-col gap-2">
                <Button
                  className={cn(ADMIN_BUTTON, "h-10 w-full")}
                  onClick={() => setApproving(true)}
                >
                  <Check className="size-4" /> {t.admin.approveRequest}
                </Button>
                <Button
                  variant="outline"
                  className={cn(ADMIN_BUTTON, "h-10 w-full")}
                  onClick={() => setRejecting(true)}
                >
                  <X className="size-4" /> {t.admin.rejectRequest}
                </Button>
              </div>
            </AdminCard>
          )}
        </div>
      </div>

      <SubscriptionApprovalDialog
        open={approving}
        onOpenChange={setApproving}
        subjectName={request.applicantName}
        dialogTitle={t.admin.approveRequest}
        confirmTitle={t.admin.confirmApproveRequestTitle}
        confirmBody={t.admin.confirmApproveRequestBody}
        initialPlanId={request.planId}
        loading={savingApprove}
        onConfirm={(input) => void confirmApprove(input)}
      />

      <AlertDialog
        open={rejecting}
        onOpenChange={(open) => !open && !savingReject && setRejecting(open)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t.admin.confirmRejectRequestTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t.admin.confirmRejectRequestBody}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={savingReject}
              onClick={() => setRejecting(false)}
            >
              {t.common.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              loading={savingReject}
              onClick={() => void confirmReject()}
            >
              {t.admin.rejectRequest}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
