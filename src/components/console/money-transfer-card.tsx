"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLocale } from "@/i18n/locale-provider";
import { bffGet, bffPost } from "@/lib/bff-client";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

/** Portefeuille d'où l'argent peut partir (celui de l'organisation, le sien). */
export type TransferSource = {
  id: string;
  label: string;
};

type MoneyTransferCardProps = {
  sources: TransferSource[];
  onDone?: () => void;
  /** Code déjà connu (lien partagé, QR scanné ailleurs) : le champ s'ouvre rempli. */
  initialRecipientCode?: string;
  formatAmount?: (value: number) => string;
};

/** Ce qu'un code de réception annonce, lu sans le consommer. */
type ReceiveCodeAnnouncement = {
  walletId: string;
  /** Qui encaissera. Vide quand le portefeuille n'affiche aucun nom. */
  recipientName: string | null;
  amount: number | null;
  reference: string | null;
  expiresAt: string;
  /** Vrai : la somme s'impose, un autre montant sera refusé. */
  amountFixed: boolean;
};

type ChallengeResponse = {
  challengeToken: string;
  expiresInSeconds: number;
  codePreview?: string | null;
};

/**
 * Transfert vers le portefeuille désigné par un code de réception jetable (fourni par le
 * destinataire, valable 10 minutes, un seul transfert), en deux temps : le kernel envoie un code au second
 * facteur, puis le transfert n'est exécuté qu'avec ce code. La source, le montant et le
 * destinataire sont figés une fois le code demandé — les modifier invalide le code côté serveur,
 * donc on verrouille les champs pour éviter un échec incompréhensible.
 */
export function MoneyTransferCard({
  sources,
  onDone,
  initialRecipientCode,
  formatAmount,
}: MoneyTransferCardProps) {
  const { t } = useLocale();
  const [sourceId, setSourceId] = useState("");
  const [recipientCode, setRecipientCode] = useState(initialRecipientCode ?? "");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [challenge, setChallenge] = useState<ChallengeResponse | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  // Ce qu'a rendu le noyau, ET pour quel code : garder les deux ensemble permet de dériver
  // l'affichage plutôt que de remettre l'annonce à zéro depuis l'effet quand le code change. Un
  // setState synchrone dans un effet enchaîne les rendus, et React le signale à juste titre.
  const [read, setRead] = useState<{
    code: string;
    announcement: ReceiveCodeAnnouncement | null;
    error: string | null;
  } | null>(null);

  const cleanCode = recipientCode.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const codeComplete = cleanCode.length === 8;

  // Interroger le noyau une fois le code entier, et pas à chaque frappe : la route est bornée en
  // nombre d'appels par minute, et un code partiel n'a rien à annoncer.
  useEffect(() => {
    if (!codeComplete) return;
    let abandoned = false;
    bffGet<ReceiveCodeAnnouncement>(`/api/payments/receive-codes/${encodeURIComponent(cleanCode)}`)
      .then((value) => {
        if (abandoned) return;
        setRead({ code: cleanCode, announcement: value, error: null });
        if (value.amountFixed && value.amount !== null) setAmount(String(value.amount));
        if (value.reference) setReference(value.reference);
      })
      .catch((error) => {
        if (abandoned) return;
        setRead({
          code: cleanCode,
          announcement: null,
          error: error instanceof Error ? error.message : t.walletOps.transferUnknownCode,
        });
      });
    return () => {
      abandoned = true;
    };
  }, [codeComplete, cleanCode, t]);

  const current = read?.code === cleanCode ? read : null;
  const announcement = current?.announcement ?? null;
  const announcementError = current?.error ?? null;
  const reading = codeComplete && !current;

  const amountFixed = announcement?.amountFixed === true && announcement.amount !== null;

  const walletId = sources.some((source) => source.id === sourceId)
    ? sourceId
    : sources[0]?.id;
  // Un transfert ne part plus vers un code qu'on n'a pas su lire : le noyau le refuserait, autant
  // ne pas faire partir un code de validation pour rien.
  const canRequest =
    Boolean(walletId) && Boolean(announcement) && Number(amount) > 0;

  async function requestCode() {
    if (!walletId) return;
    setBusy(true);
    try {
      const result = await bffPost<ChallengeResponse>(
        `/api/payments/wallets/${walletId}/transfers/challenge`,
        {
          recipientCode: recipientCode.trim(),
          amount: Number(amount),
          reference: reference.trim() || undefined,
        },
      );
      setChallenge(result);
      toast.success(t.walletOps.codeSent);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.walletOps.sendCodeError);
    } finally {
      setBusy(false);
    }
  }

  async function confirmTransfer() {
    if (!walletId || !challenge) return;
    setBusy(true);
    try {
      await bffPost(`/api/payments/wallets/${walletId}/transfers`, {
        recipientCode: recipientCode.trim(),
        amount: Number(amount),
        reference: reference.trim() || undefined,
        challengeToken: challenge.challengeToken,
        code: code.trim(),
      });
      toast.success(t.walletOps.transferSuccess);
      reset();
      onDone?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.walletOps.transferError);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setChallenge(null);
    setCode("");
    setAmount("");
    setRecipientCode("");
    setReference("");
    setRead(null);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="yypay:flex yypay:items-center yypay:gap-2">
          <ArrowUpRight className="yypay:h-5 yypay:w-5" aria-hidden="true" />
          {t.walletOps.transferTitle}
        </CardTitle>
        <CardDescription>{t.walletOps.transferDescription}</CardDescription>
      </CardHeader>
      <CardContent className="yypay:space-y-4">
        {sources.length > 1 && (
          <div className="yypay:space-y-2">
            <Label htmlFor="transfer-source">{t.walletOps.transferSource}</Label>
            <select
              id="transfer-source"
              value={walletId ?? ""}
              disabled={Boolean(challenge) || busy}
              onChange={(event) => setSourceId(event.target.value)}
              className="yypay:h-9 yypay:w-full yypay:rounded-md yypay:border yypay:border-border yypay:bg-background yypay:px-3 yypay:text-sm yypay:text-foreground"
            >
              {sources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="yypay:space-y-2">
          <Label htmlFor="transfer-target">{t.walletOps.transferTarget}</Label>
          <Input
            id="transfer-target"
            value={recipientCode}
            disabled={Boolean(challenge) || busy}
            onChange={(event) => setRecipientCode(event.target.value)}
            placeholder={t.walletOps.transferTargetPlaceholder}
            autoComplete="off"
            aria-describedby="transfer-target-hint"
            className="yypay:font-mono yypay:uppercase yypay:tracking-widest"
          />
          <p id="transfer-target-hint" className="yypay:text-xs yypay:text-muted-foreground">
            {t.walletOps.transferTargetHint}
          </p>
          {reading ? (
            <p className="yypay:text-xs yypay:text-muted-foreground">{t.walletOps.transferReading}</p>
          ) : null}
          {announcementError ? (
            <p className="yypay:text-xs yypay:text-destructive" role="alert">
              {announcementError}
            </p>
          ) : null}
          {announcement ? (
            <div aria-live="polite" className="yypay:space-y-1">
              {/* Un code se tape à la main : payer sans savoir à qui, c'est se tromper de
                  destinataire sans s'en apercevoir. */}
              <p
                className={
                  announcement.recipientName
                    ? "yypay:text-sm yypay:font-medium yypay:text-foreground"
                    : "yypay:text-sm yypay:font-medium yypay:text-amber-700"
                }
              >
                {announcement.recipientName
                  ? t.walletOps.transferRecipient(announcement.recipientName)
                  : t.walletOps.transferRecipientUnknown}
              </p>
              <p className="yypay:text-sm yypay:text-foreground">
                {amountFixed && announcement.amount !== null
                  ? t.walletOps.transferAnnouncedAmount(
                      formatAmount
                        ? formatAmount(announcement.amount)
                        : `${announcement.amount} XAF`,
                    )
                  : t.walletOps.transferFreeAmount}
              </p>
              {announcement.reference ? (
                <p className="yypay:text-xs yypay:text-muted-foreground">
                  {t.walletOps.transferAnnouncedReason(announcement.reference)}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="yypay:space-y-2">
          <Label htmlFor="transfer-amount">{t.walletOps.amount}</Label>
          <Input
            id="transfer-amount"
            type="number"
            min="1"
            value={amount}
            disabled={Boolean(challenge) || busy || amountFixed}
            readOnly={amountFixed}
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>

        <div className="yypay:space-y-2">
          <Label htmlFor="transfer-reference">{t.walletOps.transferReason}</Label>
          <Input
            id="transfer-reference"
            value={reference}
            disabled={Boolean(challenge) || busy}
            onChange={(event) => setReference(event.target.value)}
          />
        </div>

        {challenge ? (
          <div className="yypay:space-y-3 yypay:rounded-lg yypay:border yypay:border-border yypay:p-4">
            <p className="yypay:flex yypay:items-center yypay:gap-2 yypay:text-sm yypay:text-secondary">
              <ShieldCheck className="yypay:h-4 yypay:w-4" aria-hidden="true" />
              {t.walletOps.codeHint}
            </p>
            <Input
              value={code}
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label={t.walletOps.codePlaceholder}
              onChange={(event) => setCode(event.target.value)}
              placeholder={t.walletOps.codePlaceholder}
            />
            <div className="yypay:flex yypay:gap-2">
              <Button
                onClick={confirmTransfer}
                disabled={busy || code.trim().length === 0}
              >
                {t.walletOps.transferConfirm}
              </Button>
              <Button variant="outline" onClick={reset} disabled={busy}>
                {t.walletOps.cancel}
              </Button>
            </div>
          </div>
        ) : (
          <Button onClick={requestCode} disabled={!canRequest || busy}>
            {t.walletOps.requestCode}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
