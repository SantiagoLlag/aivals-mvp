"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "./LangProvider";
import LanguageToggle from "./LanguageToggle";
import { useDemo } from "./Demo";

// Un solo header para toda la app que cambia de rol según la ruta:
//  - rutas del candidato (/test/...): marca neutra, SIN enlace al dashboard y SIN "Panel del psicólogo"
//    (el candidato no debe poder saltar al panel con la lista de todas las empresas).
//  - resto (panel del psicólogo): logo que vuelve al panel + leyenda "Panel del psicólogo" + "Salir".
// Ocultar enlaces NO es control de acceso: el acceso lo decide el servidor en cada página y ruta
// (lib/auth/server.ts, requireRecruiterPage / requireRecruiterApi) y el middleware.
export default function SiteHeader({ i18nOn }: { i18nOn?: boolean }) {
  const path = usePathname() ?? "";
  const isCandidate = path.startsWith("/test/");
  const demo = useDemo(); // en la demo no hay sesión que cerrar
  const showLogout = !demo && !isCandidate && path !== "/login" && path !== "/tour";
  const { t } = useT();

  const brand = (
    <span className="flex items-center gap-2 font-semibold text-accent900">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3 L20 19 H15.2 L12 11.6 L8.8 19 H4 Z" fill="#11303a" />
        <circle cx="12" cy="15.4" r="1.5" fill="#2b7a83" />
      </svg>
      Aivals
    </span>
  );

  return (
    <header className="border-b border-line bg-white/80 backdrop-blur sticky top-0 z-10 print:hidden">
      <div className="mx-auto max-w-5xl px-5 h-14 flex items-center justify-between">
        {isCandidate ? brand : <Link href="/">{brand}</Link>}
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] uppercase tracking-[0.04em] text-text3">
            {isCandidate ? t("Evaluación de talento", "Talent assessment") : t("Panel del psicólogo", "Psychologist panel")}
          </span>
          {i18nOn && <LanguageToggle />}
          {showLogout && (
            <form action="/api/auth/logout" method="post">
              <button type="submit" className="text-[12px] text-text3 hover:text-accent">{t("Salir", "Sign out")}</button>
            </form>
          )}
        </div>
      </div>
    </header>
  );
}
