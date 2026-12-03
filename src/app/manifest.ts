import type { MetadataRoute } from "next";

// En GitHub Pages la app vive en /control-presupuesto/; en desarrollo, en la raíz.
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mi Presupuesto",
    short_name: "Presupuesto",
    description: "Registra tus gastos e ingresos hablando.",
    start_url: `${BASE}/`,
    scope: `${BASE}/`,
    display: "standalone",
    background_color: "#0f172a",
    theme_color: "#0f172a",
    lang: "es-CL",
    icons: [
      { src: `${BASE}/icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${BASE}/icon-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${BASE}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
