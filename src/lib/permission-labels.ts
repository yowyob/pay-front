/**
 * Permissions du noyau en langage courant, pour dire ce qu'un plan contient.
 *
 * Copie des libellés de la console (yowyob-frontend, src/lib/admin/permission-labels.ts) : corriger
 * les deux ensemble.
 */
type Text = { fr: string; en: string };
type Locale = keyof Text;

const ACTIONS: Record<string, Text> = {
    read: { fr: "Consulter", en: "View" },
    write: { fr: "Gérer", en: "Manage" },
    create: { fr: "Créer", en: "Create" },
    update: { fr: "Modifier", en: "Edit" },
    delete: { fr: "Supprimer", en: "Delete" },
    "delete:all": { fr: "Supprimer tous", en: "Delete all" },
    "write:all": { fr: "Modifier tous", en: "Edit all" },
    manage: { fr: "Administrer", en: "Administer" },
    approve: { fr: "Approuver", en: "Approve" },
    validate: { fr: "Valider", en: "Validate" },
    terminate: { fr: "Mettre fin aux contrats pour", en: "End the contracts of" },
    suspend: { fr: "Suspendre", en: "Suspend" },
    reactivate: { fr: "Réactiver", en: "Reactivate" },
    run: { fr: "Lancer", en: "Run" },
    post: { fr: "Comptabiliser", en: "Post" },
    close: { fr: "Clôturer", en: "Close" },
    sign: { fr: "Signer", en: "Sign" },
    mine: { fr: "Sceller", en: "Seal" },
    accept: { fr: "Accepter", en: "Accept" },
    activate: { fr: "Activer", en: "Activate" },
    reject: { fr: "Refuser", en: "Reject" },
    subscribe: { fr: "S'abonner à", en: "Subscribe to" },
    unsubscribe: { fr: "Se désabonner de", en: "Unsubscribe from" },
    request: { fr: "Demander", en: "Request" },
    regularize: { fr: "Régulariser", en: "Adjust" },
    configure: { fr: "Configurer", en: "Configure" },
    reserve: { fr: "Réserver", en: "Book" },
    unassign: { fr: "Libérer", en: "Release" },
    dispose: { fr: "Mettre au rebut", en: "Dispose of" },
    negotiate: { fr: "Négocier", en: "Negotiate" },
    apply: { fr: "Appliquer", en: "Apply" },
    override: { fr: "Forcer", en: "Override" },
    adjust: { fr: "Corriger", en: "Adjust" },
    dispatch: { fr: "Répartir", en: "Dispatch" },
    courier: { fr: "Assurer", en: "Carry out" },
    upload: { fr: "Déposer", en: "Upload" },
    fitness: { fr: "Déclarer l'aptitude pour", en: "Declare fitness for" },
    review: { fr: "Examiner", en: "Review" },
    clone: { fr: "Dupliquer", en: "Duplicate" },
    "settle-invoices": { fr: "Régler les factures avec", en: "Settle invoices with" },
};

/** Objet d'une permission : « module » seul, ou « module:objet ». */
const OBJECTS: Record<string, Text> = {
    administration: { fr: "l'administration", en: "administration" },
    "administration:roles": { fr: "les rôles", en: "roles" },
    "administration:permissions": { fr: "le catalogue des permissions", en: "the permission catalog" },
    "administration:assignments": { fr: "l'attribution des rôles", en: "role assignment" },
    "administration:settings": { fr: "les réglages d'administration", en: "administration settings" },
    "administration:audit": { fr: "le journal d'audit", en: "the audit log" },
    "administration:govern": { fr: "la gouvernance", en: "governance" },
    organizations: { fr: "l'organisation", en: "the organization" },
    "organizations:employees": { fr: "les membres de l'organisation", en: "organization members" },
    "third-parties": { fr: "les tiers", en: "third parties" },
    customer: { fr: "les clients", en: "customers" },
    portal: { fr: "le portail des tiers", en: "the third-party portal" },
    prospect: { fr: "les prospects", en: "prospects" },
    tier_doc: { fr: "les documents des tiers", en: "third-party documents" },
    products: { fr: "le catalogue commercial", en: "the business catalog" },
    inventory: { fr: "le stock", en: "stock" },
    manufacturing: { fr: "la fabrication", en: "manufacturing" },
    procurement: { fr: "les achats", en: "purchasing" },
    sales: { fr: "les ventes", en: "sales" },
    "sales:price": { fr: "les prix de vente", en: "sale prices" },
    "sales:discount": { fr: "des remises", en: "discounts" },
    "sales:document": { fr: "les documents de vente", en: "sales documents" },
    "sales:invoice": { fr: "les factures de vente", en: "sales invoices" },
    cashier: { fr: "la caisse", en: "the cash desk" },
    treasury: { fr: "la trésorerie", en: "treasury" },
    billing: { fr: "la facturation", en: "billing" },
    hrm: { fr: "les ressources humaines", en: "human resources" },
    "hrm:employee": { fr: "les employés", en: "employees" },
    "hrm:contract": { fr: "les contrats", en: "contracts" },
    "hrm:dependent": { fr: "les ayants droit", en: "dependents" },
    "hrm:onboarding": { fr: "l'intégration des nouveaux", en: "onboarding" },
    "hrm:recruitment": { fr: "le recrutement", en: "recruitment" },
    "hrm:payroll": { fr: "la paie", en: "payroll" },
    "hrm:leave": { fr: "les congés", en: "leave" },
    "hrm:timesheet": { fr: "les feuilles de temps", en: "timesheets" },
    "hrm:expense": { fr: "les notes de frais", en: "expense reports" },
    "hrm:loan": { fr: "les prêts au personnel", en: "staff loans" },
    "hrm:mission": { fr: "les missions", en: "missions" },
    "hrm:medical": { fr: "le suivi médical", en: "medical follow-up" },
    "hrm:review": { fr: "les évaluations", en: "reviews" },
    "hrm:training": { fr: "les formations", en: "training" },
    "hrm:budget": { fr: "le budget de formation", en: "the training budget" },
    "hrm:skill": { fr: "les compétences", en: "skills" },
    "hrm:declaration": { fr: "les déclarations sociales", en: "social declarations" },
    "hrm:kpi": { fr: "les indicateurs RH", en: "HR indicators" },
    payroll: { fr: "la paie", en: "payroll" },
    notifications: { fr: "les notifications", en: "notifications" },
    payments: { fr: "les paiements", en: "payments" },
    settlement: { fr: "les règlements", en: "settlements" },
    courier: { fr: "les livreurs", en: "couriers" },
    delivery: { fr: "les livraisons", en: "deliveries" },
    files: { fr: "les fichiers", en: "files" },
    accounting: { fr: "la comptabilité", en: "accounting" },
    resources: { fr: "les ressources", en: "resources" },
    settings: { fr: "les paramètres", en: "settings" },
    "blockchain:wallet": { fr: "les portefeuilles blockchain", en: "blockchain wallets" },
    "blockchain:transaction": { fr: "les transactions blockchain", en: "blockchain transactions" },
    "blockchain:anchor": { fr: "les ancrages blockchain", en: "blockchain anchors" },
    "blockchain:block": { fr: "les blocs", en: "blocks" },
    "blockchain:chain": { fr: "la chaîne", en: "the chain" },
    "education:content": { fr: "les contenus", en: "content" },
    "education:courses": { fr: "les cours", en: "courses" },
    "education:editor": { fr: "les rédacteurs", en: "editors" },
    "education:podcasts": { fr: "les podcasts", en: "podcasts" },
    forum: { fr: "le forum", en: "the forum" },
    "forum:categories": { fr: "les catégories du forum", en: "forum categories" },
    "forum:posts": { fr: "les messages du forum", en: "forum posts" },
    "newsletter:categories": { fr: "les catégories de newsletter", en: "newsletter categories" },
    "newsletter:editor": { fr: "les rédacteurs", en: "editors" },
    "newsletter:newsletter": { fr: "les newsletters", en: "newsletters" },
};

/** Quelques codes se lisent mieux en entier. */
const WHOLE: Record<string, Text> = {
    "administration:govern:business-actors": { fr: "Gouverner les Business Actors", en: "Govern Business Actors" },
    "administration:govern:organizations": { fr: "Gouverner les organisations", en: "Govern organizations" },
    "administration:govern:agencies": { fr: "Gouverner les agences", en: "Govern agencies" },
    "organizations:employees:update": { fr: "Modifier les membres de l'organisation", en: "Edit organization members" },
    "hrm:mission:accept": { fr: "Accepter ses missions", en: "Accept their missions" },
    "hrm:training:request": { fr: "Demander une formation", en: "Request training" },
    "manufacturing:launch": { fr: "Lancer des ordres de fabrication", en: "Launch production orders" },
    "manufacturing:execute": { fr: "Exécuter, suspendre ou annuler un ordre en cours", en: "Run, pause or cancel an open order" },
    "manufacturing:quality": { fr: "Contrôler la qualité et libérer les lots", en: "Check quality and release lots" },
    "manufacturing:audit:read": { fr: "Consulter le journal de l'atelier", en: "View the workshop log" },
    "treasury:accounts:manage": { fr: "Gérer les comptes bancaires", en: "Manage bank accounts" },
    "treasury:transactions:manage": { fr: "Enregistrer les opérations bancaires", en: "Record bank transactions" },
    "treasury:checks:manage": { fr: "Gérer les chèques et les remises", en: "Manage checks and deposits" },
    "treasury:reconciliation:manage": { fr: "Importer les relevés et rapprocher", en: "Import statements and reconcile" },
    "treasury:settle-invoices": { fr: "Régler des factures depuis un compte", en: "Settle invoices from an account" },
    "cashier:manage": { fr: "Tenir la caisse", en: "Run the cash desk" },
    "sales:discount:apply": { fr: "Appliquer des remises", en: "Apply discounts" },
    "delivery:courier": { fr: "Livrer en tant que livreur", en: "Deliver as a courier" },
    "tenant:admin": { fr: "Administrer l'espace", en: "Administer the space" },
    "accounting:post": { fr: "Passer les écritures comptables", en: "Post accounting entries" },
    "accounting:close": { fr: "Clôturer les exercices comptables", en: "Close fiscal years" },
    "hrm:recruitment:create": { fr: "Ouvrir des recrutements", en: "Open recruitments" },
    "hrm:onboarding:create": { fr: "Lancer l'intégration des nouveaux", en: "Start onboarding" },
    "hrm:medical:create": { fr: "Enregistrer des visites médicales", en: "Record medical visits" },
    "hrm:medical:fitness": { fr: "Déclarer l'aptitude médicale", en: "Declare medical fitness" },
    "hrm:employee:terminate": { fr: "Mettre fin au contrat d'un employé", en: "End an employee's contract" },
    "hrm:budget:create": { fr: "Créer un budget de formation", en: "Create a training budget" },
    "forum:create": { fr: "Créer des forums", en: "Create forums" },
    "forum:write:all": { fr: "Modifier tous les messages du forum", en: "Edit all forum posts" },
    "forum:delete:all": { fr: "Supprimer tous les messages du forum", en: "Delete all forum posts" },
};

/** Libellé courant d'une permission ; à défaut, le nom du catalogue, puis le code. */
export function permissionLabel(code: string, locale: Locale, fallbackName?: string): string {
    const c = code.trim().toLowerCase();
    if (WHOLE[c]) return WHOLE[c][locale];
    const parts = c.split(":");
    // « module:objet:action:qualif » (delete:all, write:all) → action composée.
    for (const actionLength of [2, 1]) {
        if (parts.length <= actionLength) continue;
        const action = ACTIONS[parts.slice(-actionLength).join(":")];
        const object = OBJECTS[parts.slice(0, -actionLength).join(":")];
        if (action && object) return locale === "fr" ? frenchContractions(`${action.fr} ${object.fr}`) : `${action.en} ${object.en}`;
    }
    return fallbackName || code;
}

/** « à les » → « aux », « de les » → « des », « Créer les » → « Créer des ». */
function frenchContractions(text: string): string {
    return text
        .replace(/ à les /g, " aux ")
        .replace(/ de les /g, " des ")
        .replace(/^Créer les /, "Créer des ");
}
