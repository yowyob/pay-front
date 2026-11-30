"use client";

import type { Till } from "@/components/console/agency-overview";
import { MoneyWithdrawalCard } from "@/components/console/money-withdrawal-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLocale } from "@/i18n/locale-provider";
import { bffGet, bffPost, bffPut } from "@/lib/bff-client";
import { RECHARGE_ORDER_STORAGE_KEY } from "@/lib/bundle-constants";
import { useEffect, useState } from "react";
import { toast } from "sonner";

type Policy = { ceiling: number | null; usedLast24Hours: number; approver: boolean };

type Props = {
  till: Till;
  money: (value: number) => string;
  version: number;
  onChanged: () => void;
};

/** Une caisse d'agence : déposer, retirer, et le plafond de retrait. */
export function AgencyTillPanel({ till, money, version, onChanged }: Props) {
  const { t } = useLocale();
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [ceiling, setCeiling] = useState("");
  const [deposit, setDeposit] = useState("");
  const [busy, setBusy] = useState(false);
  const policyPath = `/api/payments/agencies/${encodeURIComponent(till.agencyId)}/withdrawal-policy`;

  useEffect(() => {
    let cancelled = false;
    bffGet<Policy>(policyPath)
      .then((result) => {
        if (cancelled) return;
        setPolicy(result);
        setCeiling(result.ceiling === null ? "" : String(result.ceiling));
      })
      .catch(() => {
        if (!cancelled) setPolicy(null);
      });
    return () => {
      cancelled = true;
    };
  }, [policyPath, version]);

  async function saveCeiling() {
    setBusy(true);
    try {
      await bffPut(policyPath, { ceiling: Number(ceiling) });
      toast.success(t.agencies.ceilingSaved);
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.agencies.ceilingError);
    } finally {
      setBusy(false);
    }
  }

  async function makeDeposit() {
    setBusy(true);
    try {
      const order = await bffPost<{ orderId?: string; redirectUrl?: string | null }>(
        `/api/payments/wallets/${encodeURIComponent(till.walletId as string)}/recharge`,
        {
          amount: Number(deposit),
          currency: "XAF",
          provider: "MYCOOLPAY",
          method: "MOBILE_MONEY",
          idempotencyKey: `wallet-${till.walletId}-recharge-${crypto.randomUUID()}`,
        },
      );
      if (order.orderId) sessionStorage.setItem(RECHARGE_ORDER_STORAGE_KEY, order.orderId);
      if (order.redirectUrl) {
        globalThis.location.assign(order.redirectUrl);
        return;
      }
      toast.error(t.agencies.depositError);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.agencies.depositError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="yypay:grid yypay:gap-6 yypay:lg:grid-cols-2">
      <div className="yypay:space-y-6">
        {till.walletId ? (
          <Card>
            <CardHeader>
              <CardTitle>{t.agencies.depositTitle(till.agencyName)}</CardTitle>
              <CardDescription>{`${t.agencies.balance} : ${money(till.balance)}`}</CardDescription>
            </CardHeader>
            <CardContent className="yypay:space-y-3">
              <Label htmlFor="agency-deposit">{t.walletOps.amount}</Label>
              <Input
                id="agency-deposit"
                type="number"
                min="1"
                value={deposit}
                disabled={busy}
                onChange={(event) => setDeposit(event.target.value)}
              />
              <Button onClick={makeDeposit} disabled={busy || !(Number(deposit) > 0)}>
                {t.agencies.deposit}
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {policy ? (
          <Card>
            <CardHeader>
              <CardTitle>{t.agencies.ceilingTitle}</CardTitle>
              <CardDescription>
                {policy.ceiling === null
                  ? policy.approver
                    ? t.agencies.ceilingNone
                    : t.agencies.ceilingNoneForAdmin
                  : t.agencies.ceilingUsed(money(policy.usedLast24Hours), money(policy.ceiling))}
              </CardDescription>
            </CardHeader>
            {policy.approver ? (
              <CardContent className="yypay:space-y-3">
                <p className="yypay:text-sm yypay:text-muted-foreground">{t.agencies.ceilingHint}</p>
                <Label htmlFor="agency-ceiling">{t.walletOps.amount}</Label>
                <Input
                  id="agency-ceiling"
                  type="number"
                  min="0"
                  value={ceiling}
                  disabled={busy}
                  onChange={(event) => setCeiling(event.target.value)}
                />
                <Button
                  onClick={saveCeiling}
                  disabled={busy || ceiling.trim() === "" || !(Number(ceiling) >= 0)}
                >
                  {t.agencies.ceilingSave}
                </Button>
              </CardContent>
            ) : null}
          </Card>
        ) : null}
      </div>

      {till.walletId ? (
        <MoneyWithdrawalCard
          walletId={till.walletId}
          agencyId={till.agencyId}
          currency="XAF"
          onDone={onChanged}
        />
      ) : null}
    </div>
  );
}
