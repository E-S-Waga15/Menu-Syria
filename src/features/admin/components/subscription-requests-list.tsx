"use client";

import { useState } from "react";

import {
    BadgeCheck,
    Calendar,
    Check,
    Clock3,
    CreditCard,
    Inbox,
    Store,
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
    updateSubscriptionRequestStatus,
    type SubscriptionRequest,
} from "@/features/subscription-requests/services";
import { fmt, useI18n } from "@/i18n/client";
import { ApiError } from "@/lib/api/client";
import { toast } from "@/lib/toast";

const REQUEST_STATUS_TONE: Record<SubscriptionRequest["status"], AdminTone> = {
    pending: "warning",
    approved: "success",
    rejected: "danger",
};

const REQUEST_STATUS_LABEL: Record<
    SubscriptionRequest["status"],
    (t: ReturnType<typeof useI18n>["t"]) => string
> = {
    pending: (t) => t.admin.requestStatusPending,
    approved: (t) => t.admin.requestStatusApproved,
    rejected: (t) => t.admin.requestStatusRejected,
};

/**
 * Plan requests waiting on an admin's review — approving picks the exact
 * duration and activates the subscription immediately (amount owed, and any
 * agent commission, computed server-side); rejecting leaves the business on
 * its current plan. Both go through an explicit confirm step first, the same
 * two-step pattern used everywhere else a subscription actually changes.
 */
export function SubscriptionRequestsList({
    initialRequests,
}: {
    initialRequests: SubscriptionRequest[];
}) {
    const { t, lang } = useI18n();
    const [requests, setRequests] = useState(initialRequests);
    const [approving, setApproving] = useState<SubscriptionRequest | null>(null);
    const [savingApprove, setSavingApprove] = useState(false);
    const [rejecting, setRejecting] = useState<SubscriptionRequest | null>(null);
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
            const updated = await updateSubscriptionRequestStatus(
                approving.id,
                "approved",
                input,
            );
            setRequests((current) =>
                current.map((item) => (item.id === approving.id ? updated : item)),
            );
            toast.success(
                (updated as { message?: string }).message ??
                    t.admin.subscriptionRequestApproved,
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
            const updated = await updateSubscriptionRequestStatus(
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

    const dateFormat = new Intl.DateTimeFormat(
        lang === "ar" ? "ar-SY" : "en-GB",
        { day: "numeric", month: "short", year: "numeric" },
    );

    return (
        <div className="space-y-6">
            <AdminPageHeader
                title={t.admin.subscriptionRequests}
                description={t.admin.subscriptionRequestsHint}
                count={requests.length}
            />
            {requests.length === 0 ? (
                <AdminEmptyState
                    icon={Inbox}
                    title={t.admin.noSubscriptionRequests}
                />
            ) : (
                <ul className="space-y-4">
                    {requests.map((request) => (
                        <li key={request.id}>
                            <AdminCard className="space-y-4">
                                <div className="flex flex-wrap items-center gap-3.5">
                                    <AdminIconTile icon={Store} />
                                    <p className="min-w-0 flex-1 truncate font-heading text-base font-bold">
                                        {request.business?.name ??
                                            request.businessId}
                                    </p>
                                    <AdminStatusBadge
                                        tone={REQUEST_STATUS_TONE[request.status]}
                                        icon={
                                            request.status === "approved"
                                                ? BadgeCheck
                                                : request.status === "pending"
                                                  ? Clock3
                                                  : undefined
                                        }
                                    >
                                        {REQUEST_STATUS_LABEL[request.status](t)}
                                    </AdminStatusBadge>
                                </div>

                                <AdminInfoGrid className="lg:grid-cols-3">
                                    <AdminInfoItem
                                        icon={CreditCard}
                                        label={t.admin.infoPlan}
                                    >
                                        {request.plan?.name ?? request.planId}
                                    </AdminInfoItem>
                                    {request.agent?.name && (
                                        <AdminInfoItem
                                            icon={UserCheck}
                                            label={t.admin.infoAgent}
                                        >
                                            {request.agent.name}
                                        </AdminInfoItem>
                                    )}
                                    <AdminInfoItem
                                        icon={Calendar}
                                        label={t.admin.infoDate}
                                    >
                                        {dateFormat.format(
                                            new Date(request.createdAt),
                                        )}
                                    </AdminInfoItem>
                                </AdminInfoGrid>

                                {request.notes && (
                                    <AdminNote label={t.admin.infoNotes}>
                                        {request.notes}
                                    </AdminNote>
                                )}

                                {request.status === "pending" && (
                                    <AdminCardActions>
                                        <Button
                                            className={ADMIN_BUTTON}
                                            onClick={() => setApproving(request)}
                                        >
                                            <Check className="size-4" />{" "}
                                            {t.admin.approveRequest}
                                        </Button>
                                        <Button
                                            variant="outline"
                                            className={ADMIN_BUTTON}
                                            onClick={() => setRejecting(request)}
                                        >
                                            <X className="size-4" />{" "}
                                            {t.admin.rejectRequest}
                                        </Button>
                                    </AdminCardActions>
                                )}
                            </AdminCard>
                        </li>
                    ))}
                </ul>
            )}

            <SubscriptionApprovalDialog
                open={approving !== null}
                onOpenChange={(open) => !open && setApproving(null)}
                subjectName={approving?.business?.name ?? ""}
                dialogTitle={t.admin.approveRequest}
                confirmTitle={t.admin.confirmApproveRequestTitle}
                confirmBody={t.admin.confirmApproveRequestBody}
                initialPlanId={approving?.planId}
                loading={savingApprove}
                onConfirm={(input) => void confirmApprove(input)}
            />

            <AlertDialog
                open={rejecting !== null}
                onOpenChange={(open) => !open && !savingReject && setRejecting(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {fmt(t.admin.confirmRejectSubscriptionRequestTitle, {
                                name: rejecting?.business?.name ?? "",
                            })}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {fmt(t.admin.confirmRejectSubscriptionRequestBody, {
                                name: rejecting?.business?.name ?? "",
                            })}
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
