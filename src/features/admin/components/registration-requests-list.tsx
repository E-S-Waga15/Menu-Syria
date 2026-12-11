"use client";

import Link from "next/link";
import { useState } from "react";

import { usePageParam } from "@/lib/url-state";
import {
  Building2,
  Calendar,
  Check,
  Clock3,
  CreditCard,
  Eye,
  Inbox,
  MapPin,
  Phone,
  Store,
  User,
  UserCheck,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ADMIN_PAGE_SIZE, Pagination } from "@/components/shared/pagination";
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
import {
  ADMIN_BUTTON,
  AdminCard,
  AdminCardActions,
  AdminEmptyState,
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
import { useI18n } from "@/i18n/client";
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

export function RegistrationRequestsList({
  initialRequests,
}: {
  initialRequests: RegistrationRequest[];
}) {
  const { t, lang } = useI18n();
  const [requests, setRequests] = useState(initialRequests);
  const [page, setPage] = usePageParam();
  const totalPages = Math.max(1, Math.ceil(requests.length / ADMIN_PAGE_SIZE));
  const pageRequests = requests.slice(
    (page - 1) * ADMIN_PAGE_SIZE,
    page * ADMIN_PAGE_SIZE,
  );

  const [approving, setApproving] = useState<RegistrationRequest | null>(null);
  const [savingApprove, setSavingApprove] = useState(false);

  const [rejecting, setRejecting] = useState<RegistrationRequest | null>(null);
  const [savingReject, setSavingReject] = useState(false);

  const confirmApprove = async (input: {
    planId: string;
    durationType: "monthly" | "custom" | "yearly";
    durationMonths?: number;
    endDate?: string;
  }) => {
    if (!approving) return;
    setSavingApprove(true);
    try {
      const updated = await updateRegistrationRequestStatus(
        approving.id,
        "approved",
        input.planId,
        input,
      );
      setRequests((current) =>
        current.map((item) => (item.id === approving.id ? updated : item)),
      );
      toast.success(
        (updated as { message?: string }).message ?? t.admin.requestApproved,
      );
      setApproving(null);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
    } finally {
      setSavingApprove(false);
    }
  };

  const confirmReject = async () => {
    if (!rejecting) return;
    setSavingReject(true);
    try {
      const updated = await updateRegistrationRequestStatus(
        rejecting.id,
        "rejected",
      );
      setRequests((current) =>
        current.map((item) => (item.id === rejecting.id ? updated : item)),
      );
      toast.success(
        (updated as { message?: string }).message ?? t.admin.requestRejected,
      );
      setRejecting(null);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
    } finally {
      setSavingReject(false);
    }
  };

  const statusLabel = (status: RegistrationRequest["status"]) =>
    status === "approved"
      ? t.admin.requestStatusApproved
      : status === "rejected"
        ? t.admin.requestStatusRejected
        : t.admin.requestStatusPending;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={t.admin.registrationRequests}
        description={t.admin.registrationRequestsHint}
        count={requests.length}
      />
      {requests.length === 0 ? (
        <AdminEmptyState
          icon={Inbox}
          title={t.admin.noRegistrationRequests}
        />
      ) : (
        <ul className="space-y-4">
          {pageRequests.map((request) => {
            const TypeIcon = TYPE_ICON[request.type] ?? User;
            const typeWord =
              request.type === "restaurant"
                ? t.common.restaurantWord
                : request.type === "store"
                  ? t.common.storeWord
                  : t.common.agentWord;
            const canReview =
              request.status === "pending" ||
              (request.status === "approved" && !request.applicantUserId);
            const detailsHref = `/${lang}/admin/registration-requests/${request.id}`;
            return (
              <li key={request.id}>
                <AdminCard className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3.5">
                    <Link href={detailsHref} aria-label={request.applicantName}>
                      <AdminIconTile icon={TypeIcon} />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={detailsHref}
                        className="block truncate font-heading text-base font-bold transition-colors hover:text-primary"
                      >
                        {request.applicantName}
                      </Link>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {typeWord}
                      </p>
                    </div>
                    <AdminStatusBadge
                      tone={STATUS_TONE[request.status]}
                      icon={request.status === "pending" ? Clock3 : undefined}
                    >
                      {statusLabel(request.status)}
                    </AdminStatusBadge>
                  </div>

                  <AdminInfoGrid>
                    <AdminInfoItem icon={Phone} label={t.admin.infoPhone}>
                      <span dir="ltr">{request.phone}</span>
                    </AdminInfoItem>
                    <AdminInfoItem icon={Calendar} label={t.admin.infoDate}>
                      {new Intl.DateTimeFormat(
                        lang === "ar" ? "ar-SY" : "en-GB",
                        { day: "numeric", month: "short", year: "numeric" },
                      ).format(new Date(request.createdAt))}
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
                    {request.plan && (
                      <AdminInfoItem icon={CreditCard} label={t.admin.infoPlan}>
                        {request.plan.name}
                      </AdminInfoItem>
                    )}
                  </AdminInfoGrid>

                  {request.notes && (
                    <AdminNote label={t.admin.infoNotes}>
                      {request.notes}
                    </AdminNote>
                  )}

                  <AdminCardActions>
                    {canReview && (
                      <>
                        <Button
                          className={ADMIN_BUTTON}
                          onClick={() => setApproving(request)}
                        >
                          <Check className="size-4" /> {t.admin.approveRequest}
                        </Button>
                        <Button
                          variant="outline"
                          className={ADMIN_BUTTON}
                          onClick={() => setRejecting(request)}
                        >
                          <X className="size-4" /> {t.admin.rejectRequest}
                        </Button>
                      </>
                    )}
                    <Button
                      variant="ghost"
                      className={cn(ADMIN_BUTTON, "ms-auto")}
                      render={<Link href={detailsHref} />}
                    >
                      <Eye className="size-4" /> {t.admin.viewDetails}
                    </Button>
                  </AdminCardActions>
                </AdminCard>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />

      <SubscriptionApprovalDialog
        open={approving !== null}
        onOpenChange={(open) => !open && setApproving(null)}
        subjectName={approving?.applicantName ?? ""}
        dialogTitle={t.admin.approveRequest}
        confirmTitle={t.admin.confirmApproveRequestTitle}
        confirmBody={t.admin.confirmApproveRequestBody}
        initialPlanId={approving?.planId}
        loading={savingApprove}
        onConfirm={(input) => void confirmApprove(input)}
      />

      <AlertDialog
        open={!!rejecting}
        onOpenChange={(open) => !open && !savingReject && setRejecting(null)}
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
              onClick={() => setRejecting(null)}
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
