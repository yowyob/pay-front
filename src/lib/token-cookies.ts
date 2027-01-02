/**
 * Un navigateur jette sans rien dire un cookie de plus de 4 Ko. Le jeton porte les droits de la
 * personne : celui d'un propriétaire d'organisation dépasse cette taille, et sa session ne tenait
 * pas. Il est donc rangé en morceaux : « nom », « nom_2 », « nom_3 »…
 */
const PART_LENGTH = 3500;
const MAX_PARTS = 6;

/** Nom et contenu de chaque morceau ; vide pour ceux à effacer, restes d'un jeton plus long. */
export function splitToken(name: string, token: string): Array<{ name: string; value: string }> {
  if (token.length > PART_LENGTH * MAX_PARTS) throw new Error("Jeton de session trop long.");
  return Array.from({ length: MAX_PARTS }, (_, index) => ({
    name: index === 0 ? name : `${name}_${index + 1}`,
    value: token.slice(index * PART_LENGTH, (index + 1) * PART_LENGTH),
  }));
}

/** Le jeton recomposé, ou null. */
export function joinToken(name: string, read: (part: string) => string | undefined): string | null {
  let token = "";
  for (const part of splitToken(name, "")) {
    const value = read(part.name);
    if (!value) break;
    token += value;
  }
  return token || null;
}
