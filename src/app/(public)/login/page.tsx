import { LoginNotice } from "@/components/auth/login-notice";
import { publicPage, safeReturnTo } from "@/lib/yowauth";
import { redirect } from "next/navigation";

/**
 * Aucun formulaire ici : on part aussitôt sur YowAuth. La page ne s'affiche que lorsqu'il y a
 * quelque chose à dire, sinon un échec renverrait au portail sans fin.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { etat, returnTo } = await searchParams;
  const target = safeReturnTo(typeof returnTo === "string" ? returnTo : null);
  if (etat !== "echec" && etat !== "indisponible" && etat !== "organisation") {
    redirect(publicPage(`/auth/login?returnTo=${encodeURIComponent(target)}`));
  }
  return <LoginNotice state={etat} returnTo={target} />;
}
