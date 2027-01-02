"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useConsoleData } from "@/components/console/console-data-provider";
import {
  MoneyTransferCard,
  type TransferSource,
} from "@/components/console/money-transfer-card";
import { MoneyWithdrawalCard } from "@/components/console/money-withdrawal-card";
import { FrozenFundsNote } from "@/components/console/frozen-funds-note";
import { TransactionList } from "@/components/console/transaction-list";
import { useLocale } from "@/i18n/locale-provider";
import { toIntlTag } from "@/i18n/format";
import { bffPost } from "@/lib/bff-client";
import { RECHARGE_ORDER_STORAGE_KEY } from "@/lib/bundle-constants";
import { codeFromLink, shareLink } from "@/lib/receive-code-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Copy } from "lucide-react";
import { toast } from "sonner";

type RechargeResponse = {
  walletId: string;
  orderId: string;
  status: string;
  redirectUrl: string | null;
  amount: number;
  currency: string;
};

type RechargeTarget = "org" | "personal";

type ReceiveCode = {
  code: string;
  expiresAt: string;
  /** Somme attendue, quand le bénéficiaire l'a fixée. Absente : le payeur choisit. */
  amount: number | null;
  reference: string | null;
};

function formatRemaining(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * Code de réception jetable : valable 10 minutes et pour UN seul transfert. Il remplace
 * l'identifiant permanent du portefeuille, qui circulait sans pouvoir être révoqué.
 *
 * Le code peut porter la somme attendue et son motif. L'application du payeur les affiche avant
 * qu'il confirme, et la somme s'impose alors : un autre montant est refusé.
 */
function ReceiveCodePanel({
  walletId,
  formatAmount,
}: {
  walletId: string;
  formatAmount: (value: number) => string;
}) {
  const { t } = useLocale();
  const [receiveCode, setReceiveCode] = useState<ReceiveCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [expectedAmount, setExpectedAmount] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!receiveCode) return;
    const timer = globalThis.setInterval(() => setNow(Date.now()), 1000);
    return () => globalThis.clearInterval(timer);
  }, [receiveCode]);

  const remaining = receiveCode ? Date.parse(receiveCode.expiresAt) - now : 0;
  const expired = Boolean(receiveCode) && remaining <= 0;

  async function generate() {
    setBusy(true);
    try {
      const amount = Number(expectedAmount);
      const issued = await bffPost<ReceiveCode>(
        `/api/payments/wallets/${encodeURIComponent(walletId)}/receive-codes`,
        {
          amount: expectedAmount.trim() && amount > 0 ? amount : undefined,
          reference: reason.trim() || undefined,
        },
      );
      setReceiveCode(issued);
      setNow(Date.now());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t.walletOps.receiveError);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!receiveCode) return;
    try {
      await navigator.clipboard.writeText(receiveCode.code);
      toast.success(t.walletOps.copied);
    } catch {
      // Presse-papiers refusé (contexte non sécurisé) : le code reste lisible et sélectionnable.
    }
  }

  async function copyLink() {
    if (!receiveCode) return;
    try {
      await navigator.clipboard.writeText(shareLink(receiveCode.code));
      toast.success(t.walletOps.receiveLinkCopied);
    } catch {
      // Même repli : le lien reste affiché en toutes lettres.
    }
  }

  return (
    <div className="yypay:mt-4 yypay:space-y-2 yypay:border-t yypay:border-border yypay:pt-4">
      <div className="yypay:text-sm yypay:font-medium yypay:text-foreground">
        {t.walletOps.receiveTitle}
      </div>
      {receiveCode && !expired ? (
        <>
          <div className="yypay:flex yypay:flex-wrap yypay:items-center yypay:gap-2">
            <code className="yypay:rounded yypay:bg-muted yypay:px-3 yypay:py-1.5 yypay:font-mono yypay:text-lg yypay:tracking-widest yypay:text-foreground">
              {receiveCode.code}
            </code>
            <Button type="button" variant="outline" size="sm" onClick={copy}>
              <Copy className="yypay:h-3.5 yypay:w-3.5" aria-hidden="true" />
              {t.walletOps.copy}
            </Button>
          </div>
          <p className="yypay:text-sm yypay:text-foreground">
            {receiveCode.amount
              ? t.walletOps.receiveAnnouncedAmount(formatAmount(receiveCode.amount))
              : t.walletOps.receiveFreeAmount}
          </p>
          {receiveCode.reference ? (
            <p className="yypay:text-xs yypay:text-muted-foreground">{receiveCode.reference}</p>
          ) : null}
          <div className="yypay:flex yypay:flex-wrap yypay:items-center yypay:gap-2">
            <span className="yypay:text-xs yypay:text-muted-foreground">
              {t.walletOps.receiveLinkLabel}
            </span>
            <code className="yypay:rounded yypay:bg-muted yypay:px-2 yypay:py-1 yypay:font-mono yypay:text-xs yypay:text-foreground">
              {shareLink(receiveCode.code)}
            </code>
            <Button type="button" variant="outline" size="sm" onClick={copyLink}>
              <Copy className="yypay:h-3.5 yypay:w-3.5" aria-hidden="true" />
              {t.walletOps.copy}
            </Button>
          </div>
          <p className="yypay:text-xs yypay:text-muted-foreground" aria-live="polite">
            {t.walletOps.receiveValidFor(formatRemaining(remaining))}
          </p>
        </>
      ) : (
        <p className="yypay:text-xs yypay:text-muted-foreground">
          {expired ? t.walletOps.receiveExpired : t.walletOps.receiveHint}
        </p>
      )}
      <Button
        type="button"
        variant={receiveCode && !expired ? "ghost" : "outline"}
        size="sm"
        onClick={generate}
        disabled={busy}
      >
        {receiveCode ? t.walletOps.receiveRegenerate : t.walletOps.receiveGenerate}
      </Button>

      <div className="yypay:space-y-2 yypay:pt-2">
        <Label htmlFor={`receive-amount-${walletId}`}>{t.walletOps.receiveAmountLabel}</Label>
        <Input
          id={`receive-amount-${walletId}`}
          type="number"
          min="1"
          value={expectedAmount}
          disabled={busy}
          onChange={(event) => setExpectedAmount(event.target.value)}
          aria-describedby={`receive-amount-hint-${walletId}`}
        />
        <p id={`receive-amount-hint-${walletId}`} className="yypay:text-xs yypay:text-muted-foreground">
          {t.walletOps.receiveAmountHint}
        </p>
        <Label htmlFor={`receive-reason-${walletId}`}>{t.walletOps.receiveReasonLabel}</Label>
        <Input
          id={`receive-reason-${walletId}`}
          value={reason}
          disabled={busy}
          onChange={(event) => setReason(event.target.value)}
          placeholder={t.walletOps.receiveReasonPlaceholder}
        />
      </div>
    </div>
  );
}

export default function WalletPage() {
  const { user, wallet, personalWallet, sessionContext, walletLoading, refreshWallet } =
    useConsoleData();
  const { t, locale } = useLocale();
  const intlTag = toIntlTag(locale);
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const searchParams = useSearchParams();

  const organizationId = sessionContext?.organizationId ?? null;
  // La caisse renvoie ici avec ?recharge=personal|org selon le portefeuille choisi pour payer,
  // afin de recharger directement celui-là. Sans organisation active, seul le portefeuille
  // personnel existe.
  const [target, setTarget] = useState<RechargeTarget>(
    searchParams.get("recharge") === "personal" ? "personal" : "org",
  );
  const rechargeTarget: RechargeTarget = organizationId ? target : "personal";
  const balance = Number(wallet?.balance ?? 0);
  const formatAmount = (value: number) => `${value.toLocaleString(intlTag)} XAF`;

  // Code arrivé par le lien public d'un QR : le payeur le retrouve déjà rempli.
  const codeFromUrl = codeFromLink(searchParams.get("code"));

  const transferSources: TransferSource[] = [
    ...(wallet?.id
      ? [
          {
            id: wallet.id,
            label: organizationId
              ? t.walletOps.sourceOrganization
              : t.walletOps.sourcePersonal,
          },
        ]
      : []),
    ...(personalWallet?.id
      ? [{ id: personalWallet.id, label: t.walletOps.sourcePersonal }]
      : []),
  ];

  // Sans portefeuille d'organisation, on ne pouvait rien y transférer : seule une recharge mobile
  // money le créait. Le créer ne déplace aucun argent (création idempotente côté noyau).
  async function createWallet() {
    setCreating(true);
    try {
      if (organizationId) {
        await bffPost("/api/payments/wallets", {
          ownerId: organizationId,
          ownerType: "ORGANIZATION",
          ownerName: t.walletOps.organizationWalletName,
        });
      } else {
        // Le payeur lit ce nom avant de confirmer un transfert.
        await bffPost("/api/wallet/mine", { ownerName: user?.username });
      }
      await refreshWallet();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t.walletOps.createError);
    } finally {
      setCreating(false);
    }
  }

  async function recharge() {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError(t.walletOps.invalidAmount);
      return;
    }
    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      // Le portefeuille cible (organisation ou personnel) est créé à sa première recharge s'il
      // n'existe pas encore ; le noyau ne le crédite qu'à la confirmation du paiement.
      const result = await bffPost<RechargeResponse>("/api/wallet/recharge", {
        scope: rechargeTarget,
        organizationId: rechargeTarget === "org" ? organizationId ?? undefined : undefined,
        amount: value,
      });
      if (result.orderId) {
        // Au retour de MyCoolPay, la console relit cette commande et annonce le résultat.
        sessionStorage.setItem(RECHARGE_ORDER_STORAGE_KEY, result.orderId);
      }
      if (result.redirectUrl) {
        // Redirection vers le provider : le kernel créditera le wallet à la confirmation.
        window.location.href = result.redirectUrl;
        return;
      }
      setInfo(t.walletOps.rechargeInitiated(result.status));
    } catch (e) {
      setError(e instanceof Error ? e.message : t.walletOps.rechargeError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="yypay:mb-8">
        <h1 className="yypay:text-2xl yypay:font-bold yypay:text-foreground yypay:sm:text-3xl">
          {t.walletOps.title}
        </h1>
        <p className="yypay:mt-2 yypay:text-muted-foreground">{organizationId ? t.walletOps.description : t.walletOps.descriptionPersonal}</p>
      </div>

      <div className="yypay:mb-6 yypay:grid yypay:grid-cols-1 yypay:gap-6 yypay:lg:grid-cols-2">
        <Card className="yypay:p-6">
          <div className="yypay:text-sm yypay:text-muted-foreground">
            {organizationId ? t.walletOps.balanceOrganization : t.walletOps.balancePersonal}
          </div>
          <div className="yypay:text-3xl yypay:font-bold yypay:text-foreground">
            {walletLoading ? "…" : formatAmount(balance)}
          </div>
          {wallet?.id ? (
            <FrozenFundsNote walletId={wallet.id} balance={balance} formatAmount={formatAmount} />
          ) : null}
          {wallet?.id ? (
            <ReceiveCodePanel walletId={wallet.id} formatAmount={formatAmount} />
          ) : !walletLoading ? (
            <div className="yypay:mt-2 yypay:space-y-3">
              <p className="yypay:text-sm yypay:text-muted-foreground">
                {organizationId ? t.walletOps.noOrganizationWallet : t.wallet.personalEmptyState}
              </p>
              <Button onClick={createWallet} disabled={creating}>
                {organizationId ? t.walletOps.createOrganizationWallet : t.wallet.createPersonalWallet}
              </Button>
            </div>
          ) : null}
        </Card>

        {personalWallet?.id ? (
          <Card className="yypay:p-6">
            <div className="yypay:text-sm yypay:text-muted-foreground">
              {t.walletOps.personalTitle}
            </div>
            <div className="yypay:text-2xl yypay:font-semibold yypay:text-foreground">
              {formatAmount(Number(personalWallet.balance ?? 0))}
            </div>
            <FrozenFundsNote
              walletId={personalWallet.id}
              balance={Number(personalWallet.balance ?? 0)}
              formatAmount={formatAmount}
            />
            <ReceiveCodePanel walletId={personalWallet.id} formatAmount={formatAmount} />
            <p className="yypay:mt-2 yypay:text-xs yypay:text-muted-foreground">
              {t.walletOps.personalHint}
            </p>
          </Card>
        ) : null}
      </div>

      <Card className="yypay:mb-8 yypay:p-6">
        <h2 className="yypay:mb-4 yypay:text-lg yypay:font-semibold yypay:text-foreground">
          {t.walletOps.rechargeTitle}
        </h2>
        {organizationId ? (
          <fieldset className="yypay:mb-4 yypay:space-y-2">
            <legend className="yypay:mb-2 yypay:text-sm yypay:text-muted-foreground">
              {t.walletOps.rechargeTarget}
            </legend>
            {(
              [
                ["org", t.walletOps.sourceOrganization],
                ["personal", t.walletOps.sourcePersonal],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className="yypay:flex yypay:cursor-pointer yypay:items-center yypay:gap-2 yypay:text-sm yypay:text-foreground"
              >
                <input
                  type="radio"
                  name="recharge-target"
                  value={value}
                  checked={rechargeTarget === value}
                  onChange={() => setTarget(value)}
                  disabled={submitting}
                />
                {label}
              </label>
            ))}
          </fieldset>
        ) : null}
        {error ? (
          <div
            role="alert"
            className="yypay:mb-3 yypay:rounded-md yypay:bg-destructive/15 yypay:p-3 yypay:text-sm yypay:text-destructive"
          >
            {error}
          </div>
        ) : null}
        {info ? (
          <div
            role="status"
            className="yypay:mb-3 yypay:rounded-md yypay:bg-emerald-500/15 yypay:p-3 yypay:text-sm yypay:text-emerald-600"
          >
            {info}
          </div>
        ) : null}
        <div className="yypay:flex yypay:flex-wrap yypay:items-center yypay:gap-3">
          <Input
            type="number"
            min="1"
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={t.walletOps.amountPlaceholder}
            aria-label={t.walletOps.amountPlaceholder}
            className="yypay:max-w-48"
          />
          <Button onClick={recharge} disabled={submitting}>
            {submitting ? t.walletOps.redirecting : t.walletOps.rechargeCta}
          </Button>
        </div>
      </Card>

      <div className="yypay:mb-8 yypay:grid yypay:grid-cols-1 yypay:gap-6 yypay:lg:grid-cols-2">
        <MoneyTransferCard
          sources={transferSources}
          onDone={refreshWallet}
          initialRecipientCode={codeFromUrl ?? undefined}
          formatAmount={formatAmount}
        />
        <MoneyWithdrawalCard walletId={wallet?.id} onDone={refreshWallet} />
      </div>

      <div className="yypay:mb-4">
        <h2 className="yypay:text-lg yypay:font-semibold yypay:text-foreground">
          {t.walletOps.history}
        </h2>
      </div>
      <TransactionList walletId={wallet?.id} walletName={wallet?.ownerName} />
    </>
  );
}
