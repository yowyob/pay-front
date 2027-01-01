# YowYob Payment (yy-pay)

BFF Next.js pour l'API IWM - authentification, paiements, portefeuilles et abonnements, avec parcours métier complet **YowYob Payment**.

Les types TypeScript sont générés depuis les specs OpenAPI. Aucun schéma métier n'est défini en dur dans le code applicatif.

## Prérequis

- Node.js 20+
- npm

## Configuration

1. Copier le fichier d'exemple :

```bash
cp .env.example .env
```

1. Renseigner les variables dans `.env` :

| Variable                  | Description                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| `IWM_API_BASE_URL`        | URL de base de l'API IWM                                                                     |
| `IWM_CLIENT_ID`           | Identifiant client (`X-Client-Id`)                                                           |
| `IWM_API_KEY`             | Clé API (`X-Api-Key`)                                                                        |
| `PAYMENT_PAYER_REFERENCE` | Référence payeur MYCOOLPAY (ex. `+237690295069`), injectée côté BFF                          |
| `COOKIE_ACCESS_TOKEN`     | Nom du cookie httpOnly JWT (défaut : `yy_pay_access_token`)                                  |
| `COOKIE_REFRESH_TOKEN`    | Nom du cookie refresh token                                                                  |
| `COOKIE_ORGANIZATION_ID`  | Nom du cookie organisation active                                                            |
| `COOKIE_WALLET_ID`        | Nom du cookie wallet actif                                                                   |
| `COOKIE_ACTOR_ID`         | Nom du cookie actor utilisateur                                                              |
| `COOKIE_TENANT_ID`        | Nom du cookie tenant (`X-Tenant-Id`), renseigné via `discover-contexts` / `select-context`   |
| `PAYMENT_CALLBACK_URL`         | URL de retour MYCOOLPAY en cas de succès (ex. `http://localhost:3000/console?payment=success`) |
| `PAYMENT_FAILURE_CALLBACK_URL` | URL de retour MYCOOLPAY en cas d'échec ou d'annulation (ex. `http://localhost:3000/console?payment=failure`) |
| `NEXT_PUBLIC_BASE_PATH`   | Sous-chemin de déploiement (ex. `/pay` si servi depuis `https://kernel-core.yowyob.com/pay`). Vide en local. Doit être défini **au build**. |

## Déploiement sous un sous-chemin (ex. `/pay`)

Si le frontend est servi depuis `https://kernel-core.yowyob.com/pay` (plutôt qu'à la racine du domaine) :

1. Définir `NEXT_PUBLIC_BASE_PATH=/pay` **avant `npm run build`** (la valeur est figée dans le bundle, pas modifiable au runtime).
2. Mettre à jour `APP_BASE_URL` et les `PAYMENT_*_CALLBACK_URL` pour inclure le préfixe `/pay` (ex. `https://kernel-core.yowyob.com/pay/console?payment=success`).
3. Le reverse proxy/ingress devant l'app doit transmettre les requêtes `/pay/*` **sans stripper le préfixe** (Next.js gère lui-même le routing via `basePath`).
4. Les cookies de session sont scopés au sous-chemin (`path` = `NEXT_PUBLIC_BASE_PATH` si défini, `/` sinon) pour éviter qu'ils circulent vers d'autres services hébergés sur le même domaine (ex. `/kernel-api`).

## Parcours utilisateur

1. **Landing** (`/`) - présentation, ancres Documentation / Tarifs
2. **Login** (`/login`) - identifiants → MFA email → cookie httpOnly posé par le BFF
3. **Organisations** (`/organizations`) - `POST /api/auth/discover-contexts` (pose le cookie `tenantId`) puis `select-context`, cookie `organizationId`
4. **Console** (`/console`) - wallet, transactions, plans
5. **Paiement** - un plan se paie avec le portefeuille de l'organisation (`/api/plans/offers/{code}/purchase`, confirmé par un code) ; le portefeuille se recharge par MYCOOLPAY (`recharge` + `recharge-orders/refresh`)

Le mot de passe n'est **jamais** stocké en cookie : il reste en mémoire (Zustand) uniquement pendant la sélection d'organisation.

Règle sécurité : le front **ne fournit jamais le montant** d'un plan, le Kernel le fixe. La recharge wallet suit le même principe : montant saisi pour la recharge provider, crédit effectif après `POST /api/payments/wallets/recharge-orders/{orderId}/refresh`.

## Commandes

```bash
# Générer les types payment + auth
npm run generate:api

# Build + démarrage
npm run dev

# Build de production (régénère les types via prebuild)
npm run build

# Démarrer en production
npm start

# Linter
npm run lint
```

## Authentification & session

- Le BFF pose des cookies **httpOnly** (`secure` en production, `sameSite: lax`)
- Le client front utilise `bff-client.ts` avec `credentials: "include"` - **aucun** header `Authorization` manuel
- `iwm-auth-client` / `iwm-payment-client` transmettent `X-Client-Id`, `X-Api-Key`, `X-Tenant-Id`
- Routes utilitaires : `GET /api/session/me`, `GET /api/session/context`

### Proxy (protection des routes)

- Public : `/`, `/login`, `/api/*`
- Protégé : `/organizations`, `/console`
- Sans token → `/login`
- Sans `organizationId` → `/organizations`

## Endpoints BFF - payment

| Méthode | Route                                                     | Opération                     |
| ------- | --------------------------------------------------------- | ----------------------------- |
| *       | `/api/plans/offers/[...path]`                             | relais limité vers `/api/plans/…` |
| POST    | `/api/payments/wallets`                                   | createWallet                  |
| GET     | `/api/payments/wallets/owner/{ownerId}`                   | getWalletByOwner              |
| GET     | `/api/payments/wallets/{walletId}`                        | getWallet                     |
| POST    | `/api/payments/wallets/{walletId}/recharge`               | recharge provider (MYCOOLPAY) |
| GET     | `/api/payments/wallets/{walletId}/recharge-orders`        | historique recharges          |
| GET     | `/api/payments/wallets/recharge-orders/{orderId}`         | détail recharge               |
| POST    | `/api/payments/wallets/recharge-orders/{orderId}/refresh` | rafraîchir + créditer wallet  |
| POST    | `/api/payments/wallets/{walletId}/pay`                    | pay                           |
| GET     | `/api/payments/wallets/{walletId}/transactions`           | listTransactions              |
| GET     | `/api/payments/wallets/{walletId}/can-operate?amount=`    | canOperate                    |
| GET     | `/api/payments/orders`                                    | history                       |
| POST    | `/api/payments/orders`                                    | initiate                      |
| GET     | `/api/payments/orders/{id}`                               | get                           |
| POST    | `/api/payments/orders/{id}/refresh`                       | refresh                       |

La recharge wallet injecte côté BFF : `clientId`, `payerReference`, `currency` (défaut `XAF`).

**Non exposé :** `POST /api/payments/orders/callbacks/{provider}` - webhooks → backend IWM direct.

## Endpoints BFF - auth (sélection)

| Méthode | Route                         | Comportement BFF                        |
| ------- | ----------------------------- | --------------------------------------- |
| POST    | `/api/auth/login`             | Proxy → retourne `mfaToken`             |
| POST    | `/api/auth/login/mfa/confirm` | Proxy → **Set-Cookie** access token     |
| POST    | `/api/auth/discover-contexts` | Proxy standard                          |
| POST    | `/api/auth/select-context`    | Proxy → **Set-Cookie** `organizationId` |
| GET     | `/api/auth/me/memberships`    | Liste des appartenances (cookie auth)     |
| POST    | `/api/auth/logout`            | Proxy → **clear** cookies session       |
| GET     | `/api/users/me`               | Proxy avec cookie auth                  |

## Structure des pages

```
src/app/
  (public)/
    page.tsx              # Landing YowYob Payment
    login/page.tsx        # Wizard auth MFA
  (protected)/
    layout.tsx            # Layout protégé
    organizations/page.tsx
    console/page.tsx
src/components/
  layout/                 # SiteHeader, ConsoleHeader
  auth/                   # Formulaires login (inline dans pages)
  console/                # WalletCard, TransactionList
  plans/                  # Plans d'application et packages
  ui/                     # Composants shadcn-style
src/stores/
  auth-wizard-store.ts    # Credentials temporaires org picker
src/lib/
  session-cookies.ts      # Gestion cookies httpOnly
  bff-client.ts           # fetch BFF credentials include
```

## Design system

| Token       | Valeur    | Usage                  |
| ----------- | --------- | ---------------------- |
| `primary`   | `#1b4df5` | CTA, boutons           |
| `secondary` | `#48546b` | Texte secondaire       |
| `white`     | `#ffffff` | Fond cartes            |
| `navy`      | `#0f172a` | Titres, onglets actifs |
| `surface`   | `#f8fafc` | Fond page              |

- **Police :** Plus Jakarta Sans
- **Icônes :** lucide-react
- **UI :** composants shadcn-style (Radix + CVA)
- **Tailwind v4 :** préfixe `yypay:` sur toutes les classes utilitaires

## Mise à jour OpenAPI

1. Remplacer `openapi/openapi-payment.json` et/ou `openapi/openapi-auth.json`
2. Exécuter `npm run generate:api`
3. Vérifier les routes BFF
4. Committer les fichiers `src/types/schemas-*.d.ts`
