import illustrations from "./mascot-pictograms.generated.json";

/** Public artwork only. Used by the build to prepare every mascot image offline. */
export const MASCOT_PUBLIC_ASSETS = [...new Set([
  ...illustrations.map(item => item.imageUrl),
  "/mascotes/ops.webp", "/mascotes/categorias.svg", "/mascotes/conectores.svg",
  "/mascotes/falar.webp", "/mascotes/ajuda.webp", "/mascotes/dor-moderada.webp",
])].sort();
