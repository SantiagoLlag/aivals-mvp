"use client";
// Elige el marco de la página según la ruta. La vitrina de servicios (FF_VITRINA) trae su
// propio marco a pantalla completa; todo lo demás conserva el header del panel y el <main>
// centrado de siempre. Con el flag apagado el resultado es idéntico al layout anterior.
import { usePathname } from "next/navigation";

export default function AppShell({ vitrinaOn, chrome, children }: { vitrinaOn: boolean; chrome: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname() ?? "";
  if (vitrinaOn && (path === "/vitrina" || path.startsWith("/vitrina/"))) return <>{children}</>;
  return (
    <>
      {chrome}
      <main className="mx-auto max-w-5xl px-5 py-8">{children}</main>
    </>
  );
}
