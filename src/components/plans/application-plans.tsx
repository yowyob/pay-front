"use client";

import { useConsoleData } from "@/components/console/console-data-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toIntlTag } from "@/i18n/format";
import { useLocale } from "@/i18n/locale-provider";
import { bffFetch, bffGet, bffPost } from "@/lib/bff-client";
import {
  applicationsOf,
  canTry,
  packageAction,
  planAction,
  renewalTotal,
  separateTotal,
  type OfferAction,
  type OfferCatalog,
  type OfferPlan,
  type OfferSubscription,
} from "@/lib/offer-terms";
import { permissionLabel } from "@/lib/permission-labels";
import { cn } from "@/lib/utils";
import { Check, Loader2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

const API = "/api/plans/offers";
const SHOWN = 6;

type Due = { price: number; deducted: number; amount: number; dueAt: string | null };
type Challenge = { challengeToken: string; codePreview?: string | null };
/** `path` : route du noyau qui débite ; sa variante `/challenge` envoie le code. */
type Order = { title: string; period: string; path: string; action: OfferAction; price: number; kind: "plan" | "package" };

function useFormats() {
  const { t, locale } = useLocale();
  const tag = toIntlTag(locale);
  return {
    t: t.offers,
    locale,
    money: (value: number) => `${value.toLocaleString(tag)} XAF`,
    count: (value: number) => value.toLocaleString(tag),
    day: (iso: string) =>
      new Date(iso).toLocaleDateString(tag, { day: "numeric", month: "long", year: "numeric" }),
    period: (days: number) =>
      days === 30 || days === 31
        ? t.offers.perMonth
        : days >= 360 && days <= 366
          ? t.offers.perYear
          : t.offers.perDays(days),
  };
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Ce que l'organisation peut souscrire, et ce qu'elle a déjà. */
export function ApplicationPlans({
  catalog,
  subscriptions,
  onChanged,
}: {
  catalog: OfferCatalog;
  subscriptions: OfferSubscription[];
  onChanged: () => Promise<void>;
}) {
  const { t, money, period } = useFormats();
  const { sessionContext } = useConsoleData();
  const [order, setOrder] = useState<Order | null>(null);
  const organizationId = sessionContext?.organizationId ?? undefined;
  const held = new Map(subscriptions.map((s) => [s.applicationClientId, s]));

  async function startTrial(plan: OfferPlan) {
    try {
      await bffPost(`${API}/${plan.code}/trial`, { organizationId });
      toast.success(t.trialOpened(plan.trialDays));
      await onChanged();
    } catch (error) {
      toast.error(messageOf(error));
    }
  }

  return (
    <div className="yypay:space-y-10">
      <p className="yypay:text-sm yypay:text-muted-foreground">{t.intro}</p>
      {applicationsOf(catalog).map((application) => {
        const subscription = held.get(application.clientId);
        return (
          <section key={application.clientId} aria-label={application.name} className="yypay:space-y-3">
            <h2 className="yypay:text-lg yypay:font-semibold yypay:text-foreground">{application.name}</h2>
            {subscription?.active && (
              <CurrentPlan
                subscription={subscription}
                catalog={catalog}
                organizationId={organizationId}
                onChanged={onChanged}
              />
            )}
            <ul className="yypay:grid yypay:gap-4 yypay:sm:grid-cols-2 yypay:xl:grid-cols-3">
              {application.plans.map((plan) => {
                const action = planAction(plan, subscription);
                return (
                  <PlanCard
                    key={plan.code}
                    plan={plan}
                    names={catalog.permissionNames}
                    action={action}
                    onOrder={() =>
                      setOrder({
                        title: `${application.name} · ${plan.name}`,
                        period: period(plan.periodDays),
                        path: `${API}/${plan.code}/${action === "change" ? "change" : "purchase"}`,
                        action,
                        price: plan.price,
                        kind: "plan",
                      })
                    }
                    onTry={canTry(plan, subscription) ? () => startTrial(plan) : undefined}
                  />
                );
              })}
            </ul>
          </section>
        );
      })}

      {catalog.packages.length > 0 && (
        <section aria-label={t.packages} className="yypay:space-y-3">
          <h2 className="yypay:text-lg yypay:font-semibold yypay:text-foreground">{t.packages}</h2>
          <p className="yypay:text-sm yypay:text-muted-foreground">{t.packagesHint}</p>
          <ul className="yypay:grid yypay:gap-4 yypay:sm:grid-cols-2 yypay:xl:grid-cols-3">
            {catalog.packages.map((offer) => {
              const action = packageAction(offer, subscriptions);
              const separate = separateTotal(offer, catalog.plans);
              return (
                <OfferCard
                  key={offer.code}
                  name={offer.name}
                  description={offer.description}
                  price={offer.price}
                  periodDays={offer.periodDays}
                  current={action === "current"}
                  note={separate !== null && separate > offer.price ? t.cheaper(money(separate - offer.price)) : undefined}
                  footer={
                    <Button
                      disabled={action === "current"}
                      onClick={() =>
                        setOrder({
                          title: offer.name,
                          period: period(offer.periodDays),
                          path: `${API}/packages/${offer.code}/purchase`,
                          action,
                          price: offer.price,
                          kind: "package",
                        })
                      }
                    >
                      {t.actions[action]}
                    </Button>
                  }
                >
                  <PackagedPlans codes={offer.planCodes} plans={catalog.plans} />
                </OfferCard>
              );
            })}
          </ul>
        </section>
      )}

      <Dialog open={order !== null} onOpenChange={(open) => !open && setOrder(null)}>
        <DialogContent className="yypay:max-h-[90vh] yypay:overflow-y-auto">
          {order && (
            <OrderFlow
              key={order.path}
              order={order}
              organizationId={organizationId}
              onClose={() => setOrder(null)}
              onDone={async () => {
                setOrder(null);
                await onChanged();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Included({ children }: { children: ReactNode }) {
  return (
    <li className="yypay:flex yypay:gap-2">
      <Check className="yypay:mt-0.5 yypay:h-4 yypay:w-4 yypay:shrink-0 yypay:text-success" aria-hidden />
      <span>{children}</span>
    </li>
  );
}

function OfferCard({
  name,
  description,
  price,
  periodDays,
  current,
  note,
  children,
  footer,
}: {
  name: string;
  description?: string | null;
  price: number;
  periodDays: number;
  current: boolean;
  note?: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  const { t, money, period } = useFormats();
  return (
    <li
      className={cn(
        "yypay:flex yypay:flex-col yypay:rounded-2xl yypay:border yypay:bg-card yypay:p-5 yypay:shadow-card",
        current ? "yypay:border-primary" : "yypay:border-border",
      )}
    >
      <h3 className="yypay:font-semibold yypay:text-foreground">{name}</h3>
      {description && <p className="yypay:mt-1 yypay:text-sm yypay:text-muted-foreground">{description}</p>}
      <p className="yypay:mt-3 yypay:text-foreground">
        <span className="yypay:text-2xl yypay:font-bold">{price > 0 ? money(price) : t.free}</span>{" "}
        {price > 0 && <span className="yypay:text-sm yypay:text-muted-foreground">{period(periodDays)}</span>}
      </p>
      {note && <p className="yypay:text-sm yypay:text-success">{note}</p>}
      <ul className="yypay:mt-3 yypay:flex-1 yypay:space-y-1.5 yypay:text-sm yypay:text-foreground">{children}</ul>
      <div className="yypay:mt-4 yypay:flex yypay:flex-col yypay:gap-2">{footer}</div>
    </li>
  );
}

function PlanCard({
  plan,
  names,
  action,
  onOrder,
  onTry,
}: {
  plan: OfferPlan;
  names: Record<string, string>;
  action: OfferAction;
  onOrder: () => void;
  onTry?: () => Promise<void>;
}) {
  const { t, count, locale } = useFormats();
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const permissions = plan.permissions.map((code) => permissionLabel(code, locale, names[code])).sort((a, b) => a.localeCompare(b));
  return (
    <OfferCard
      name={plan.name}
      description={plan.description}
      price={plan.price}
      periodDays={plan.periodDays}
      current={action === "current"}
      footer={
        <>
          <Button disabled={action === "current" || action === "packaged"} onClick={onOrder}>
            {t.actions[action]}
          </Button>
          {onTry && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void onTry().finally(() => setBusy(false));
              }}
            >
              {t.tryFree(plan.trialDays)}
            </Button>
          )}
        </>
      }
    >
      {Object.entries(plan.limits ?? {})
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, value]) => (
          <li key={key} className="yypay:font-medium">
            {t.limit(key.charAt(0).toUpperCase() + key.slice(1), count(value))}
          </li>
        ))}
      {plan.requestsPerDay ? (
        <li className="yypay:font-medium">{t.requests(count(plan.requestsPerDay))}</li>
      ) : null}
      {(all ? permissions : permissions.slice(0, SHOWN)).map((name) => (
        <Included key={name}>{name}</Included>
      ))}
      {permissions.length > SHOWN && (
        <li>
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll(!all)}
            className="yypay:text-sm yypay:font-medium yypay:text-primary yypay:hover:underline"
          >
            {all ? t.seeLess : t.seeAll(permissions.length)}
          </button>
        </li>
      )}
    </OfferCard>
  );
}

/** Les mêmes offres pour un visiteur : les lire ne demande aucun compte, les prendre demande une connexion. */
export function PublicOffers({ catalog, onSelect }: { catalog: OfferCatalog; onSelect: () => void }) {
  const { t } = useFormats();
  const grid = "yypay:grid yypay:gap-4 yypay:sm:grid-cols-2 yypay:xl:grid-cols-3";
  return (
    <div className="yypay:mt-10 yypay:space-y-10">
      {applicationsOf(catalog).map((application) => (
        <section key={application.clientId} aria-label={application.name} className="yypay:space-y-3">
          <h3 className="yypay:text-lg yypay:font-semibold yypay:text-foreground">{application.name}</h3>
          <ul className={grid}>
            {application.plans.map((plan) => (
              <PlanCard key={plan.code} plan={plan} names={catalog.permissionNames} action="buy" onOrder={onSelect} />
            ))}
          </ul>
        </section>
      ))}
      {catalog.packages.length > 0 && (
        <section aria-label={t.packages} className="yypay:space-y-3">
          <h3 className="yypay:text-lg yypay:font-semibold yypay:text-foreground">{t.packages}</h3>
          <p className="yypay:text-sm yypay:text-muted-foreground">{t.packagesHint}</p>
          <ul className={grid}>
            {catalog.packages.map((offer) => (
              <OfferCard
                key={offer.code}
                name={offer.name}
                description={offer.description}
                price={offer.price}
                periodDays={offer.periodDays}
                current={false}
                footer={<Button onClick={onSelect}>{t.actions.buy}</Button>}
              >
                <PackagedPlans codes={offer.planCodes} plans={catalog.plans} />
              </OfferCard>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PackagedPlans({ codes, plans }: { codes: string[]; plans: OfferPlan[] }) {
  return codes.map((code) => {
    const plan = plans.find((one) => one.code === code);
    return (
      <Included key={code}>
        {plan ? `${plan.applicationName ?? plan.applicationClientId} · ${plan.name}` : code}
      </Included>
    );
  });
}

/** Saisie du code ; `onConfirm` lève l'erreur à montrer. */
function CodeForm({
  text,
  challenge,
  label,
  onBack,
  onConfirm,
}: {
  text: string;
  challenge: Challenge;
  label: string;
  onBack: () => void;
  onConfirm: (code: string) => Promise<void>;
}) {
  const { t } = useFormats();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onConfirm(code.trim());
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="yypay:space-y-4">
      <p className="yypay:flex yypay:gap-2 yypay:text-sm yypay:text-muted-foreground">
        <ShieldCheck className="yypay:h-4 yypay:w-4 yypay:shrink-0" aria-hidden /> {text}
      </p>
      <div className="yypay:space-y-2">
        <Label htmlFor="offer-code">{t.codeLabel}</Label>
        <Input
          id="offer-code"
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
        {challenge.codePreview && (
          <p className="yypay:text-xs yypay:text-muted-foreground">
            {t.testCode} {challenge.codePreview}
          </p>
        )}
      </div>
      {error && <p role="alert" className="yypay:text-sm yypay:text-destructive">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onBack}>{t.back}</Button>
        <Button type="submit" disabled={busy || !code.trim()}>{label}</Button>
      </DialogFooter>
    </form>
  );
}

/** Le montant exact, puis le code, puis le débit du portefeuille de l'organisation. */
function OrderFlow({
  order,
  organizationId,
  onClose,
  onDone,
}: {
  order: Order;
  organizationId?: string;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const { t, money, day } = useFormats();
  const { wallet } = useConsoleData();
  const [due, setDue] = useState<Due | null>(null);
  const [automatic, setAutomatic] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const query = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : "";

  useEffect(() => {
    let alive = true;
    async function compute(): Promise<Due> {
      if (order.kind === "package") {
        const quote = await bffGet<Omit<Due, "dueAt">>(`${order.path.replace(/purchase$/, "quote")}${query}`);
        return { ...quote, dueAt: null };
      }
      if (order.action !== "change") {
        return { price: order.price, deducted: 0, amount: order.price, dueAt: null };
      }
      const change = await bffGet<{ immediate: boolean; amount: number; effectiveAt: string }>(`${order.path}${query}`);
      return change.immediate
        ? { price: order.price, deducted: order.price - change.amount, amount: change.amount, dueAt: null }
        : { price: order.price, deducted: 0, amount: 0, dueAt: change.effectiveAt };
    }
    compute()
      .then((found) => alive && setDue(found))
      .catch((cause) => alive && setError(messageOf(cause)));
    return () => {
      alive = false;
    };
  }, [order, query]);

  async function apply(challengeToken?: string, mfaCode?: string) {
    await bffPost(order.path, { organizationId, automaticRenewal: automatic, challengeToken, mfaCode });
    toast.success(t.done(order.title));
    await onDone();
  }

  async function proceed() {
    if (!due) return;
    setBusy(true);
    setError(null);
    try {
      if (due.amount > 0) {
        setChallenge(
          await bffPost<Challenge>(`${order.path}/challenge`, { organizationId, automaticRenewal: automatic }),
        );
      } else {
        await apply();
      }
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  const balance = Number(wallet?.balance ?? 0);
  const missing = due ? Math.max(0, due.amount - balance) : 0;
  const row = "yypay:flex yypay:justify-between yypay:gap-3";

  return (
    <>
      <DialogHeader>
        <DialogTitle>{order.title}</DialogTitle>
        <DialogDescription>{t.intro}</DialogDescription>
      </DialogHeader>
      {challenge && due ? (
        <CodeForm
          text={t.codeSent(money(due.amount))}
          challenge={challenge}
          label={t.pay(money(due.amount))}
          onBack={() => setChallenge(null)}
          onConfirm={(code) => apply(challenge.challengeToken, code)}
        />
      ) : (
        <div className="yypay:space-y-4">
          {!due && !error && (
            <p className="yypay:flex yypay:items-center yypay:gap-2 yypay:text-sm yypay:text-muted-foreground">
              <Loader2 className="yypay:h-4 yypay:w-4 yypay:animate-spin" aria-hidden /> {t.computing}
            </p>
          )}
          {due && (
            <dl className="yypay:space-y-1.5 yypay:rounded-lg yypay:bg-muted/50 yypay:p-4 yypay:text-sm yypay:text-foreground">
              <div className={row}><dt>{t.price}</dt><dd>{due.price > 0 ? `${money(due.price)} ${order.period}` : t.free}</dd></div>
              {due.deducted > 0 && (
                <div className={cn(row, "yypay:text-success")}><dt>{t.deducted}</dt><dd>− {money(due.deducted)}</dd></div>
              )}
              <div className={cn(row, "yypay:border-t yypay:border-border yypay:pt-2 yypay:font-semibold")}>
                <dt>{t.due}</dt><dd>{money(due.amount)}</dd>
              </div>
              {due.amount > 0 && (
                <div className={cn(row, "yypay:text-muted-foreground")}><dt>{t.balance}</dt><dd>{money(balance)}</dd></div>
              )}
            </dl>
          )}
          {due?.dueAt && (
            <p className="yypay:text-sm yypay:text-muted-foreground">{due.price > 0 ? t.later(day(due.dueAt), money(due.price)) : t.laterFree(day(due.dueAt))}</p>
          )}
          {due && order.action !== "change" && (
            <label className="yypay:flex yypay:cursor-pointer yypay:items-start yypay:gap-3 yypay:rounded-lg yypay:border yypay:border-border yypay:p-3 yypay:text-sm yypay:text-foreground">
              <input
                type="checkbox"
                className="yypay:mt-0.5 yypay:h-4 yypay:w-4"
                checked={automatic}
                onChange={(event) => setAutomatic(event.target.checked)}
              />
              <span>
                <span className="yypay:block yypay:font-medium">{t.automatic}</span>
                <span className="yypay:block yypay:text-xs yypay:text-muted-foreground">{due.price > 0 ? t.automaticHint : t.automaticHintFree}</span>
              </span>
            </label>
          )}
          {missing > 0 && (
            <p className="yypay:rounded-lg yypay:border yypay:border-border yypay:p-3 yypay:text-sm yypay:text-foreground">
              {t.missing(money(missing))}{" "}
              <Link href="/console/wallet" className="yypay:font-semibold yypay:text-primary yypay:hover:underline">
                {t.fund}
              </Link>
            </p>
          )}
          {error && <p role="alert" className="yypay:text-sm yypay:text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={onClose}>{t.back}</Button>
            <Button disabled={busy || !due || missing > 0} onClick={() => void proceed()}>
              {due && due.amount > 0 ? t.pay(money(due.amount)) : t.confirm}
            </Button>
          </DialogFooter>
        </div>
      )}
    </>
  );
}

/** Le plan en cours, son échéance, et ce qu'on peut en faire. */
function CurrentPlan({
  subscription,
  catalog,
  organizationId,
  onChanged,
}: {
  subscription: OfferSubscription;
  catalog: OfferCatalog;
  organizationId?: string;
  onChanged: () => Promise<void>;
}) {
  const { t, money, day } = useFormats();
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const base = `${API}/subscriptions/${subscription.applicationClientId}`;
  const named = (code: string) => catalog.plans.find((plan) => plan.code === code)?.name ?? code;
  const price = renewalTotal(subscription, catalog);
  const end = day(subscription.paidUntil);
  const status = subscription.trial
    ? t.status.trial(end)
    : subscription.inGrace
      ? t.status.grace(end, day(subscription.accessUntil))
      : subscription.cancelled
        ? t.status.cancelled(end)
        : subscription.automaticRenewal
          ? t.status.automatic(end)
          : t.status.paid(end);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="yypay:flex yypay:flex-wrap yypay:items-center yypay:gap-3 yypay:p-4">
      <div className="yypay:min-w-0 yypay:flex-1 yypay:basis-64 yypay:text-sm">
        <p className="yypay:flex yypay:flex-wrap yypay:items-center yypay:gap-2 yypay:font-semibold yypay:text-foreground">
          {named(subscription.planCode)}
          <Badge variant={subscription.inGrace ? "destructive" : subscription.cancelled ? "secondary" : "success"}>
            {t.actions.current}
          </Badge>
        </p>
        <p className="yypay:text-muted-foreground">
          {status} {subscription.nextPlanCode && t.status.next(named(subscription.nextPlanCode))}
        </p>
      </div>
      {!subscription.trial && (
        <div className="yypay:flex yypay:flex-wrap yypay:gap-2">
          {subscription.automaticRenewal ? (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const query = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : "";
                  await bffFetch(`${base}/automatic-renewal${query}`, { method: "DELETE" });
                  await onChanged();
                })
              }
            >
              {t.stopAutomatic}
            </Button>
          ) : (
            price !== null && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void run(async () =>
                    setChallenge(await bffPost<Challenge>(`${base}/automatic-renewal/challenge`, { organizationId })),
                  )
                }
              >
                {t.automatic}
              </Button>
            )
          )}
          {!subscription.cancelled && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setCancelling(true)}>{t.cancel}</Button>
          )}
        </div>
      )}

      <Dialog open={challenge !== null} onOpenChange={(open) => !open && setChallenge(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.automatic}</DialogTitle>
            <DialogDescription>{price ? t.automaticHint : t.automaticHintFree}</DialogDescription>
          </DialogHeader>
          {challenge && (
            <CodeForm
              text={price ? t.automaticCode(money(price)) : t.automaticCodeFree}
              challenge={challenge}
              label={t.confirm}
              onBack={() => setChallenge(null)}
              onConfirm={async (code) => {
                await bffPost(`${base}/automatic-renewal`, {
                  organizationId,
                  challengeToken: challenge.challengeToken,
                  mfaCode: code,
                });
                setChallenge(null);
                await onChanged();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={cancelling} onOpenChange={setCancelling}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.cancel}</DialogTitle>
            <DialogDescription>{subscription.inGrace ? t.cancelNow : t.cancelConfirm(end)}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelling(false)}>{t.keep}</Button>
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await bffPost(`${base}/cancel`, { organizationId });
                  setCancelling(false);
                  await onChanged();
                })
              }
            >
              {t.cancel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
