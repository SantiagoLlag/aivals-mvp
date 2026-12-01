"use client";
// Estado de la demo pública (DEMO_MODE=1) para los client components. El servidor lo decide
// (lib/demo/mode.ts) y el layout lo provee; aquí solo se usa para mostrarlo con honestidad y
// deshabilitar acciones. Deshabilitar NO es el control: cada ruta /api responde 403 en la demo.
import { createContext, useContext } from "react";
import { useT } from "./LangProvider";

const Ctx = createContext(false);

export function DemoProvider({ demo, children }: { demo: boolean; children: React.ReactNode }) {
  return <Ctx.Provider value={demo}>{children}</Ctx.Provider>;
}

export function useDemo(): boolean {
  return useContext(Ctx);
}

// Banner fijo bajo el header en toda la demo.
export function DemoBanner() {
  const { t } = useT();
  return (
    <div role="status" className="border-b border-warning/30 bg-warning/10 print:hidden">
      <div className="mx-auto max-w-5xl px-5 py-2 text-[13px] text-ink flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <b className="font-semibold">{t("Demo: datos sintéticos, solo lectura", "Demo: synthetic data, read-only")}</b>
        <span className="text-text2">
          {t(
            "Personas, empresas y resultados son ficticios. Crear, editar y las llamadas a IA o voz están desactivados.",
            "People, companies and results are fictitious. Creating, editing and AI or voice calls are disabled."
          )}
        </span>
      </div>
    </div>
  );
}

// Nota breve junto a acciones deshabilitadas. No renderiza nada fuera de la demo.
export function DemoHint({ className = "" }: { className?: string }) {
  const demo = useDemo();
  const { t } = useT();
  if (!demo) return null;
  return (
    <p className={`text-[11px] text-text3 ${className}`}>
      {t("Desactivado en la demo (solo lectura).", "Disabled in the demo (read-only).")}
    </p>
  );
}
