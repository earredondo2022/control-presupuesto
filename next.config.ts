import type { NextConfig } from "next";

// En producción la app se publica en GitHub Pages: https://earredondo2022.github.io/control-presupuesto/
// En desarrollo (npm run dev) se sirve en la raíz: http://localhost:3000/
const basePath = process.env.NODE_ENV === "production" ? "/control-presupuesto" : "";

const nextConfig: NextConfig = {
  output: "export", // sitio estático (sin servidor), igual que mis-hijos
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;
