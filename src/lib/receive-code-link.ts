import { withBasePath } from "@/lib/base-path";

/**
 * Le lien public d'un code de réception, celui que porte aussi le QR de l'application mobile.
 *
 * Même chemin des deux côtés : ouvert sur un téléphone où Yowyob Pay est installée, le lien
 * d'application vérifié envoie dans l'application ; ailleurs, il tombe sur la page du site.
 */
export const RECEIVE_CODE_PATH = "/p/";

export function shareLink(code: string): string {
  const chemin = withBasePath(`${RECEIVE_CODE_PATH}${encodeURIComponent(code.trim())}`);
  if (typeof window === "undefined") {
    return chemin;
  }
  return `${window.location.origin}${chemin}`;
}

/**
 * Le code que porte un lien ou un texte, ou `null`.
 *
 * Même lecture que le noyau : huit caractères, séparateurs et casse indifférents. Un texte qui
 * n'est pas un code est refusé plutôt que transmis tel quel.
 */
export function codeFromLink(value: string | null | undefined): string | null {
  if (!value) return null;
  const texte = value.trim();
  const candidat = texte.includes(RECEIVE_CODE_PATH)
    ? decodeURIComponent(texte.slice(texte.lastIndexOf(RECEIVE_CODE_PATH) + RECEIVE_CODE_PATH.length))
    : texte;
  const normalise = candidat.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return /^[2-9A-HJKMNP-Z]{8}$/.test(normalise)
    ? `${normalise.slice(0, 4)}-${normalise.slice(4)}`
    : null;
}
