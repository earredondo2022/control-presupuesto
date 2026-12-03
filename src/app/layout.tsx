import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mi Presupuesto",
  description: "Registra tus gastos e ingresos hablando.",
  appleWebApp: { capable: true, title: "Presupuesto", statusBarStyle: "black-translucent" },
  icons: { apple: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icon-180.png` },
};

export const viewport: Viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-CL">
      <body className="antialiased">{children}</body>
    </html>
  );
}
