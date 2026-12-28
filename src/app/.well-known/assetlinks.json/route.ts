/**
 * Liens d'application Android (App Links).
 *
 * Ce fichier dit à Android que `https://pay-dev.yowyob.com/mobile/retour` appartient à
 * l'application : le système l'ouvre alors directement, sans passer par le navigateur,
 * et aucune autre application ne peut revendiquer cette adresse.
 *
 * Il exige l'empreinte SHA-256 du certificat qui signe l'APK, que seul le porteur de la
 * clé de signature connaît. Tant qu'elle n'est pas fournie, cette route rend 404 : publier
 * une empreinte fausse est pire que ne rien publier, puisque Android refuserait la
 * vérification en silence et le retour resterait cassé sans qu'on sache pourquoi.
 *
 *   ANDROID_APP_PACKAGE        com.yowyob.pay
 *   ANDROID_CERT_FINGERPRINTS  AA:BB:… (plusieurs séparées par une virgule)
 */
// Dynamique, et non figé à la construction : l'empreinte arrive par l'environnement du
// conteneur, donc une route statique y répondrait avec ce qu'on savait au moment du build,
// c'est-à-dire 404 pour toujours.
export const dynamic = "force-dynamic";

export function GET() {
  const paquet = process.env.ANDROID_APP_PACKAGE;
  const empreintes = (process.env.ANDROID_CERT_FINGERPRINTS ?? "")
    .split(",")
    .map((empreinte) => empreinte.trim())
    .filter(Boolean);

  if (!paquet || empreintes.length === 0) {
    return new Response(null, { status: 404 });
  }

  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: paquet,
        sha256_cert_fingerprints: empreintes,
      },
    },
  ]);
}
