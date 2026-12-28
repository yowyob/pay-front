/**
 * Liens universels iPhone (Universal Links).
 *
 * Même rôle que `assetlinks.json` côté Android : iOS ouvre l'application au lieu du
 * navigateur sur `/mobile/retour`. L'identifiant attendu est « <équipe>.<bundle> », par
 * exemple ABCDE12345.com.yowyob.pay, et seul le compte développeur le connaît.
 *
 * Servi par une route et non depuis `public/` : le fichier n'a pas d'extension, et Apple
 * exige qu'il soit rendu en application/json, ce qu'un fichier statique sans extension ne
 * garantit pas. Rend 404 tant que l'identifiant n'est pas fourni.
 *
 *   APPLE_APP_IDS  ABCDE12345.com.yowyob.pay (plusieurs séparés par une virgule)
 */
// Dynamique, et non figé à la construction : l'empreinte arrive par l'environnement du
// conteneur, donc une route statique y répondrait avec ce qu'on savait au moment du build,
// c'est-à-dire 404 pour toujours.
export const dynamic = "force-dynamic";

export function GET() {
  const applications = (process.env.APPLE_APP_IDS ?? "")
    .split(",")
    .map((identifiant) => identifiant.trim())
    .filter(Boolean);

  if (applications.length === 0) {
    return new Response(null, { status: 404 });
  }

  return Response.json(
    {
      applinks: {
        details: applications.map((identifiant) => ({
          appIDs: [identifiant],
          components: [{ "/": "/mobile/retour", comment: "Retour de connexion" }],
        })),
      },
    },
    { headers: { "content-type": "application/json" } },
  );
}
