"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/i18n/locale-provider";
import { bffGet, bffPost } from "@/lib/bff-client";
import { useEffect, useState } from "react";
import { toast } from "sonner";

type WithdrawalRequest = {
  id: string;
  agencyId: string;
  amount: number;
  maskedPhone: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "USED";
  reason?: string | null;
  expired: boolean;
};

type Props = {
  canDecide: boolean;
  names: Record<string, string>;
  money: (value: number) => string;
  onDecided: () => void;
};

/** Demandes de retrait au-delà du plafond : l'organisation décide, l'agence suit les siennes. */
export function AgencyWithdrawalRequests({ canDecide, names, money, onDecided }: Props) {
  const { t } = useLocale();
  const [requests, setRequests] = useState<WithdrawalRequest[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    bffGet<Array<Omit<WithdrawalRequest, "expired"> & { expiresAt: string }>>(
      "/api/payments/agencies/withdrawal-requests",
    )
      .then((list) => {
        if (cancelled) return;
        const now = Date.now();
        setRequests(
          (list ?? []).slice(0, 20).map((request) => ({
            ...request,
            expired:
              (request.status === "PENDING" || request.status === "APPROVED") &&
              Date.parse(request.expiresAt) <= now,
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setRequests([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (requests.length === 0) return null;

  async function decide(request: WithdrawalRequest, approved: boolean) {
    setBusy(true);
    try {
      await bffPost(
        `/api/payments/agencies/withdrawal-requests/${encodeURIComponent(request.id)}/decision`,
        { approved, reason: approved ? null : (reasons[request.id] ?? "").trim() || null },
      );
      toast.success(t.agencies.decided);
      onDecided();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.agencies.decisionError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.agencies.requestsTitle}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="yypay:divide-y yypay:divide-border">
          {requests.map((request) => (
            <li key={request.id} className="yypay:space-y-2 yypay:py-3">
              <div className="yypay:flex yypay:items-center yypay:justify-between yypay:gap-3">
                <p className="yypay:text-foreground">
                  <span className="yypay:font-medium">{names[request.agencyId] ?? ""}</span>{" "}
                  {t.agencies.requestLine(money(request.amount), request.maskedPhone)}
                </p>
                <Badge variant={request.status === "APPROVED" && !request.expired ? "success" : "secondary"}>
                  {t.agencies.status[request.expired ? "EXPIRED" : request.status]}
                </Badge>
              </div>
              {request.reason ? (
                <p className="yypay:text-sm yypay:text-muted-foreground">{request.reason}</p>
              ) : null}
              {canDecide && request.status === "PENDING" && !request.expired ? (
                <div className="yypay:flex yypay:flex-wrap yypay:gap-2">
                  <Button size="sm" disabled={busy} onClick={() => decide(request, true)}>
                    {t.agencies.approve}
                  </Button>
                  <Input
                    className="yypay:w-56"
                    aria-label={t.agencies.reason}
                    placeholder={t.agencies.reason}
                    maxLength={500}
                    value={reasons[request.id] ?? ""}
                    onChange={(event) =>
                      setReasons((current) => ({ ...current, [request.id]: event.target.value }))
                    }
                  />
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => decide(request, false)}>
                    {t.agencies.reject}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
