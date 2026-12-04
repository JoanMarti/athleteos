import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Unísono: Fitbit y Suunto en un solo sitio",
  description:
    "Conecta tu Fitbit y tu reloj Suunto: tus entrenos viajan solos entre las dos plataformas y ves sueño, HRV y carga de entreno juntos.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-dvh">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <Link href="/" className="wide text-lg font-extrabold tracking-tight">
            Unísono
          </Link>
          <nav className="flex items-center gap-5 text-sm">
            <Link href="/#como-funciona" className="hidden hover:underline sm:inline">
              Cómo funciona
            </Link>
            <Link href="/privacidad" className="hidden hover:underline sm:inline">
              Privacidad
            </Link>
            <Link href="/panel" className="rounded-full bg-ink px-4 py-2 font-semibold text-fog hover:bg-night">
              Mi panel
            </Link>
          </nav>
        </header>
        {children}
        <footer className="mx-auto mt-24 max-w-6xl border-t border-line px-5 py-10 text-sm text-muted sm:px-8">
          <p className="max-w-[70ch]">
            Unísono es un servicio independiente. No está afiliado a Suunto ni a Google. Fitbit es una marca de Google LLC y
            Suunto es una marca de Suunto Oy. Usa las API oficiales de ambas empresas con tu permiso.
          </p>
          <p className="mt-3">
            <Link href="/privacidad" className="underline">
              Privacidad y datos
            </Link>
          </p>
        </footer>
      </body>
    </html>
  );
}
