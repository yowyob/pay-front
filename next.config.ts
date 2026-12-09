import type { NextConfig } from "next";

// Le chemin de base vient de la construction, et non plus du code.
//
// L'interface etait servie sous kernel-core.yowyob.com/pay, d'ou un basePath
// code en dur : sans StripPrefix cote Traefik, il etait indispensable au
// routage. Elle passe sur son propre domaine, ou ce prefixe ferait rendre 404
// a la racine. BASE_PATH vide est donc le cas normal, et "/pay" reste
// disponible pour servir de nouveau sous un chemin.
//
// Next fige cette valeur dans le paquet : elle se donne au build
// (--build-arg BASE_PATH=...), pas a l'execution.
const basePath = process.env.BASE_PATH ?? "";

const nextConfig: NextConfig = {
  ...(basePath ? { basePath } : {}),
  typescript: { ignoreBuildErrors: true },
  reactCompiler: true,
};

export default nextConfig;
