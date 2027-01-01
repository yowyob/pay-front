/** Plans et packages vus par l'acheteur : formes du noyau et choix à proposer. Aucun appel ici. */

export type OfferPlan = {
    code: string;
    applicationClientId: string;
    applicationName?: string | null;
    iconUri?: string | null;
    name: string;
    description?: string | null;
    price: number;
    currency: string;
    periodDays: number;
    graceDays: number;
    trialDays: number;
    requestsPerDay?: number | null;
    limits?: Record<string, number> | null;
    permissions: string[];
};

export type OfferPackage = {
    code: string;
    name: string;
    description?: string | null;
    price: number;
    currency: string;
    periodDays: number;
    graceDays: number;
    planCodes: string[];
};

export type OfferCatalog = {
    plans: OfferPlan[];
    packages: OfferPackage[];
    /** Nom lisible des permissions. */
    permissionNames: Record<string, string>;
    /** Services d'accès vendus par un plan : ils ne se proposent plus à l'unité. */
    replacedServices: string[];
};

export const EMPTY_CATALOG: OfferCatalog = { plans: [], packages: [], permissionNames: {}, replacedServices: [] };

/** Une seule ligne par application ; elle reste après la fin du plan. */
export type OfferSubscription = {
    applicationClientId: string;
    planCode: string;
    packageCode?: string | null;
    trial: boolean;
    paidUntil: string;
    accessUntil: string;
    /** L'accès est ouvert, jours de grâce compris. */
    active: boolean;
    inGrace: boolean;
    automaticRenewal: boolean;
    renewalPrice?: number | null;
    nextPlanCode?: string | null;
    cancelled: boolean;
};

export type OfferApplication = { clientId: string; name: string; iconUri?: string | null; plans: OfferPlan[] };

/** Les plans en vente, rangés par application, du moins cher au plus cher. */
export function applicationsOf(catalog: OfferCatalog): OfferApplication[] {
    const found = new Map<string, OfferApplication>();
    for (const plan of catalog.plans) {
        const application = found.get(plan.applicationClientId)
            ?? { clientId: plan.applicationClientId, name: plan.applicationName || plan.applicationClientId, iconUri: plan.iconUri, plans: [] };
        application.plans.push(plan);
        found.set(plan.applicationClientId, application);
    }
    return [...found.values()]
        .map((application) => ({ ...application, plans: application.plans.sort((a, b) => a.price - b.price) }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * - `buy` : pas de plan payé en cours, ou essai ou grâce ;
 * - `renew` : même plan, dans ses derniers jours : la période suivante s'ajoute ;
 * - `change` : un autre plan court, ou revenir sur une baisse prévue ;
 * - `current` : rien à faire ; `packaged` : le plan en cours vient d'un package, il ne se change pas seul.
 */
export type OfferAction = "buy" | "renew" | "change" | "current" | "packaged";

const DAY = 86_400_000;

const runs = (subscription: OfferSubscription | undefined, now: number): subscription is OfferSubscription =>
    Boolean(subscription?.active && !subscription.trial && Date.parse(subscription.paidUntil) > now);

/** Le noyau accepte de payer d'avance dans les 7 derniers jours, ou la moitié d'une période courte. */
const endsSoon = (subscription: OfferSubscription, periodDays: number, now: number) =>
    Date.parse(subscription.paidUntil) < now + Math.min(7, Math.floor(periodDays / 2)) * DAY;

export function planAction(plan: OfferPlan, subscription: OfferSubscription | undefined, now = Date.now()): OfferAction {
    if (!runs(subscription, now)) return "buy";
    if (subscription.packageCode) return "packaged";
    if (subscription.planCode !== plan.code || subscription.nextPlanCode) return "change";
    return endsSoon(subscription, plan.periodDays, now) ? "renew" : "current";
}

export function packageAction(offer: OfferPackage, subscriptions: OfferSubscription[], now = Date.now()): OfferAction {
    const held = subscriptions.filter((s) => runs(s, now) && s.packageCode === offer.code);
    if (held.length === 0) return "buy";
    return held.every((s) => endsSoon(s, offer.periodDays, now)) ? "renew" : "current";
}

/** L'essai ne vaut qu'une fois par application, avant tout abonnement. */
export const canTry = (plan: OfferPlan, subscription: OfferSubscription | undefined) =>
    plan.trialDays > 0 && !subscription;

/** Ce que coûtent séparément les plans d'un package, sur sa durée ; `null` si on ne peut pas comparer. */
export function separateTotal(offer: OfferPackage, plans: OfferPlan[]): number | null {
    const parts = offer.planCodes.map((code) => plans.find((plan) => plan.code === code));
    if (!parts.length || parts.some((plan) => !plan || plan.currency !== offer.currency)) return null;
    return Math.round(parts.reduce((sum, plan) => sum + (plan!.price * offer.periodDays) / plan!.periodDays, 0));
}

/** Prix du prochain renouvellement, d'après ce qui se vend ; `null` si ce n'est plus en vente. */
export function renewalTotal(subscription: OfferSubscription, catalog: OfferCatalog): number | null {
    if (subscription.packageCode) return catalog.packages.find((p) => p.code === subscription.packageCode)?.price ?? null;
    const code = subscription.nextPlanCode || subscription.planCode;
    return catalog.plans.find((plan) => plan.code === code)?.price ?? null;
}
