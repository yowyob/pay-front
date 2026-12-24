# Caisse Yowyob — intégration d'une plateforme

Toute plateforme Yowyob qui vend quelque chose (plan, article, service, billet…) fait régler l'achat
par **YowYob Payment**, ouvert en SSO. Un acheteur qui a un compte paie **avec son portefeuille** ;
la recharge et le retrait du portefeuille passent par le mobile money (MyCoolPay). Un acheteur
**sans compte** peut aussi régler l'achat directement en mobile money (section 3).

| Environnement | Noyau (API) | Caisse (pages ouvertes à l'acheteur) |
|---|---|---|
| Production | `https://kernel-core.yowyob.com` | `https://pay.yowyob.com` |
| Développement | `https://kernel-core-dev.yowyob.com/kernel-api` | `https://pay-dev.yowyob.com` |

Prenez `checkoutUrl` tel que le noyau le rend, sans le recomposer : il pointe déjà vers la bonne caisse.

```mermaid
sequenceDiagram
  participant P as Serveur de la plateforme
  participant N as Noyau (kernel-core)
  participant B as Navigateur de l'acheteur
  participant Y as YowYob Payment (pay.yowyob.com)

  P->>N: POST /api/payments/checkout-sessions (clé d'API)
  N-->>P: session + checkoutUrl
  P-->>B: ouvrir checkoutUrl (popup ou redirection)
  B->>Y: /checkout/{id} — connexion SSO si besoin
  Y-->>B: vendeur, articles, prix, portefeuille
  B->>Y: Acheter (code de validation) ou Annuler
  Y->>N: transfert acheteur -> vendeur
  N-->>P: rappel webhookUrl {sessionId, status}
  Y-->>B: postMessage à la fenêtre d'origine, ou retour sur returnUrl
  P->>N: GET /api/payments/checkout-sessions/{id} (vérification)
```

## Principes

- **Le prix est fixé par le serveur de la plateforme**, jamais par le navigateur : la session est créée
  avec la clé d'API de l'application cliente.
- **L'argent va au vendeur** : le règlement est un transfert du portefeuille de l'acheteur vers celui
  de l'organisation vendeuse. Il apparaît dans l'historique des deux.
- **Une plateforme est une place de marché** : elle n'appartient à personne et vend les produits de
  nombreuses organisations et agences. Elle désigne le vendeur à chaque achat ; l'argent va toujours
  à ce vendeur, jamais à la plateforme, et l'acheteur voit son nom avant de payer.
- **Une session ne se règle qu'une fois** ; elle expire au bout de **30 minutes** par défaut
  (`validitySeconds` pour un autre délai).
- **Ne livrez qu'après vérification** : le rappel et le message navigateur ne sont pas signés ; relisez
  la session avec votre clé avant de livrer.

## 1. Créer la session (serveur à serveur)

```http
POST https://kernel-core.yowyob.com/api/payments/checkout-sessions
X-Client-Id: <client id de votre application>
X-Api-Key:   <clé de votre application>
X-Tenant-Id: <tenant>
Content-Type: application/json

{
  "merchantOrganizationId": "11111111-1111-1111-1111-111111111111",
  "merchantAgencyId": "22222222-2222-2222-2222-222222222222",
  "items": [
    { "label": "Leçon de conduite", "description": "1 h", "quantity": 2, "unitAmount": 1500 },
    { "label": "Livret", "quantity": 1, "unitAmount": 500 }
  ],
  "currency": "XAF",
  "reference": "CMD-2026-001",
  "returnUrl": "https://app.exemple.com/commande/CMD-2026-001",
  "webhookUrl": "https://api.exemple.com/yowyob/checkout"
}
```

| Champ | Obligatoire | Règle |
|---|---|---|
| `merchantOrganizationId` | oui | Organisation à qui appartient le produit et qui encaisse (son portefeuille est crédité). Toute application validée peut désigner n'importe quelle organisation du tenant. |
| `merchantAgencyId` | non | Agence de cette organisation qui vend le produit. Elle doit appartenir à l'organisation ; elle est affichée à l'acheteur. L'argent reste versé au portefeuille de l'organisation. |
| `items` | oui | 1 à 50 lignes ; `quantity` 1 à 10 000 ; `unitAmount` > 0, deux décimales au plus. Le total est calculé par le noyau. |
| `currency` | non | `XAF`, seule devise acceptée (les portefeuilles sont en XAF, sans conversion). |
| `reference` | non | Votre numéro de commande. **Idempotent** : la même référence renvoie la même session (refus si elle désigne un autre achat). Une session annulée ou expirée le reste : pour proposer à nouveau l'achat, utilisez une **nouvelle** référence. |
| `returnUrl` | non | Adresse **https** publique où renvoyer l'acheteur ; son origine reçoit le `postMessage`. |
| `webhookUrl` | non | Adresse **https** publique (nom de domaine, pas d'IP ni de réseau interne) avertie à la fin. |
| `validitySeconds` | non | Délai laissé à l'acheteur, de 60 secondes à 7 jours (30 minutes sans lui). Hors de ces bornes : 400, jamais ramené en silence à une autre échéance. |
| `beneficiaryActorId`, `beneficiaryName` | non | La personne pour qui l'achat est fait (voir « Payer pour quelqu'un d'autre »). |
| `commissionBps` | non | Commission fixée par votre application, en points de base (100 = 1 %). Voir « Commission ». |

Réponse `201` :

```json
{
  "success": true,
  "data": {
    "session": { "id": "…", "status": "OPEN", "amount": 3500, "currency": "XAF", "expiresAt": "…" },
    "checkoutUrl": "https://pay.yowyob.com/checkout/…"
  }
}
```

### Payer pour quelqu'un d'autre

Avec `beneficiaryActorId` (et `beneficiaryName`, affiché), l'achat est fait **pour** cette personne.
Vous transmettez `checkoutUrl` à qui vous voulez : n'importe quelle personne connectée peut payer à
sa place, et la personne désignée peut aussi payer elle-même. Le rappel (section 4) renvoie
`beneficiaryActorId`. Sans ces champs, rien ne change.

### Commission

La commission dépend du plan commercial auquel le **vendeur** a souscrit (service PAYMENT) :

- plan sans politique de commission : aucune commission, et un `commissionBps` envoyé est refusé ;
- taux fixé par l'administrateur, ou taux global : prélevé et versé à la plateforme, vous n'envoyez rien ;
- taux laissé à l'application : envoyez `commissionBps`, dans la limite du plafond du plan. Il est
  versé au portefeuille du **propriétaire de votre application**.

Le vendeur reçoit le montant net. Avec un gel des fonds (section 5), c'est ce montant net qui est gelé.

### Faire souscrire un service Yowyob

Les services Yowyob n'ont pas de vendeur. À la place de `merchantOrganizationId` et `items`, envoyez
`subscription` ; `reference`, `returnUrl`, `webhookUrl` et toute la suite de ce guide restent valables.

```json
{
  "subscription": {
    "organizationId": "11111111-1111-1111-1111-111111111111",
    "services": ["HRM", "PAYROLL"],
    "billingPeriod": "MONTHLY"
  },
  "reference": "SOUSCRIPTION-42",
  "returnUrl": "https://app.exemple.com/abonnement"
}
```

- `organizationId` est l'organisation qui reçoit les services. `billingPeriod` vaut `MONTHLY` ou `YEARLY`.
- N'envoyez pas de montant : le noyau fixe le prix.
- Le client paie avec un portefeuille (le sien ou celui de son organisation), pas par mobile money direct.
- Au paiement, le portefeuille est débité et les services sont activés ensemble. Vous n'avez rien à
  activer : relisez la session, `PAID` veut dire que la souscription est en place.

## 2. Ouvrir la caisse

En popup :

```javascript
const popup = window.open(checkoutUrl, "yowyob-pay", "width=480,height=760");

// L'origine de la caisse : https://pay.yowyob.com (https://pay-dev.yowyob.com en développement).
const CAISSE = new URL(checkoutUrl).origin;

window.addEventListener("message", (event) => {
  if (event.origin !== CAISSE) return;
  if (event.data?.type !== "yowyob-checkout") return;
  // { type, sessionId, status: "PAID" | "CANCELLED" | "EXPIRED", reference }
  // Prévenez votre serveur, qui VÉRIFIE la session (section 4) avant de livrer.
});
```

Ou en redirection : `window.location.assign(checkoutUrl)`. À la fin, l'acheteur revient sur
`returnUrl?checkout={id}&status={PAID|CANCELLED|EXPIRED}`.

Si l'acheteur n'est pas connecté sur YowYob Payment, il se connecte (SSO, MFA), choisit son espace,
puis revient directement sur l'achat. Il doit se connecter dans le **même tenant** que celui de la
session (`X-Tenant-Id` à la création) ; sinon l'achat lui apparaît introuvable.

## 3. Ce que voit l'acheteur

Le vendeur, les articles, le total, l'échéance, et le choix du portefeuille (personnel, ou celui de
son organisation s'il en est administrateur) avec son solde. Il **achète** — un code de validation lui
est envoyé, puis le montant est transféré au vendeur — ou il **annule**. Solde insuffisant : il
recharge son portefeuille (mobile money) puis revient régler.

**Acheteur sans compte.** La même page lui propose de payer directement en mobile money : un lien
vers la page du prestataire (MyCoolPay), et un QR code pour payer avec son téléphone quand il lit sur
un ordinateur. Il n'a ni compte ni portefeuille à créer. Pour vous, rien ne change : la session passe
à `PAID`, le rappel part, et vous vérifiez la session de la même façon. Seule différence : il n'a pas
de portefeuille où être remboursé (voir la fin de la section 5).

## 4. Être averti et vérifier

Rappel envoyé à `webhookUrl` (trois tentatives) :

```json
{ "event": "checkout.session.paid", "sessionId": "…", "status": "PAID", "reference": "CMD-2026-001", "occurredAt": "…" }
```

Événements : `checkout.session.paid`, `checkout.session.cancelled`. Avant de livrer, **relisez** :

```http
GET https://kernel-core.yowyob.com/api/payments/checkout-sessions/{id}
X-Client-Id / X-Api-Key / X-Tenant-Id
```

Ne livrez que si `status` vaut `PAID` et que `amount`, `currency`, `reference` et
`merchantOrganizationId` (et `merchantAgencyId` le cas échéant) sont ceux attendus.
Seule l'application qui a créé la session peut la relire.

## 5. Paiement à l'avance : geler les fonds

Pour une commande livrée plus tard, demandez que l'argent arrive **gelé** chez le vendeur : il le
voit, mais ne peut pas l'utiliser tant que **vous** ne l'avez pas décidé. YowYob Payment ne décide
rien à votre place.

À la création de la session, ajoutez :

```json
"hold": { "enabled": true, "expiresInSeconds": 172800, "expiryAction": "REFUND" }
```

`expiresInSeconds` et `expiryAction` (`RELEASE` ou `REFUND`) sont facultatifs et vont ensemble : à
l'échéance, comptée depuis le paiement, ce qui reste gelé est dégelé ou rendu automatiquement.
Sans échéance, le gel attend votre décision.

Ensuite, quand vous le décidez (mêmes en-têtes `X-Client-Id` / `X-Api-Key` / `X-Tenant-Id`) :

```http
GET  https://kernel-core.yowyob.com/api/payments/checkout-sessions/{id}/hold
POST https://kernel-core.yowyob.com/api/payments/checkout-sessions/{id}/hold/release
POST https://kernel-core.yowyob.com/api/payments/checkout-sessions/{id}/hold/refund
POST https://kernel-core.yowyob.com/api/payments/checkout-sessions/{id}/hold/settle
```

| Appel | Quand | Corps |
|---|---|---|
| `release` | L'acheteur confirme la réception : le vendeur peut utiliser l'argent. | aucun (tout), ou `{ "amount": 7000 }` |
| `refund` | La commande est annulée : l'argent revient dans le portefeuille de l'acheteur. | aucun (tout), ou `{ "amount": 3000 }` |
| `settle` | Vous avez tranché un litige : une part au vendeur, une part rendue, en une fois. | `{ "releaseAmount": 7000, "refundAmount": 3000 }` |

Les décisions partielles s'additionnent jusqu'à épuiser le gel ; deux décisions simultanées ne
peuvent jamais sortir plus que le montant gelé. Réponse : le gel, avec `amount`, `releasedAmount`,
`refundedAmount`, `remainingAmount`, `status` (`ACTIVE` puis `CLOSED`) et `refundable`.

**Acheteur sans compte** (réglé par mobile money) : le montant net est gelé de la même façon, mais il
n'a pas de portefeuille où le rendre : `refundable` vaut `false` et `refund` répond 409. Dégelez, ou
remboursez-le par un autre moyen ; une échéance `REFUND` ne s'applique pas à ce cas.

Erreurs propres au gel : `SETTLEMENT_NOT_FOUND` (404 : pas de gel, ou session d'une autre
application), `SETTLEMENT_CONFLICT` (409 : montant au-delà de ce qui reste, gel déjà soldé, renvoi
impossible), `SETTLEMENT_INVALID` (400).

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| — | 401 | Clé d'application absente, invalide, ou application pas encore validée. |
| `CHECKOUT_INVALID` | 400 | Requête invalide (articles, montants, devise autre que XAF, adresses, agence hors de l'organisation). |
| `CHECKOUT_NOT_FOUND` | 404 | Session inconnue (ou d'un autre tenant / d'une autre application). |
| `CHECKOUT_CLOSED` | 409 | Session déjà réglée, annulée ou expirée. |
| `PAYMENT_INSUFFICIENT_BALANCE` | 422 | Solde insuffisant (côté acheteur). |
