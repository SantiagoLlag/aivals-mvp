// Flujo del candidato. Fuera de la demo es transparente (renderiza la página tal cual).
// En la demo pública (DEMO_MODE=1) el flujo está CERRADO: ningún token abre actividades,
// porque enviarlas escribiría datos y la CV, el AC y la voz gastan en IA/ElevenLabs. Además
// cada ruta /api/test/... responde 403 y el store de la demo no resuelve tokens.
import Link from "next/link";
import { isDemoMode } from "@/lib/demo/mode";
import { getServerT } from "@/lib/i18n-server";

export default function CandidateLayout({ children }: { children: React.ReactNode }) {
  if (!isDemoMode()) return <>{children}</>;
  const { t } = getServerT();
  return (
    <div className="card text-center py-12 max-w-lg mx-auto">
      <h1 className="text-lg font-bold">{t("El flujo del candidato está cerrado en la demo", "The candidate flow is closed in the demo")}</h1>
      <p className="text-sm text-neutral-600 mt-2">
        {t(
          "Responder las actividades guardaría datos y usaría servicios de IA y voz, así que en esta demo pública no se puede. Puedes ver el resultado final en los reportes de ejemplo.",
          "Answering the activities would store data and use AI and voice services, so it is not possible in this public demo. You can see the end result in the sample reports."
        )}
      </p>
      <div className="mt-4 flex justify-center gap-2">
        <Link href="/" className="btn-primary">{t("Ver el panel de ejemplo", "View the sample dashboard")}</Link>
        <Link href="/tour" className="btn-ghost">{t("Tour", "Tour")}</Link>
      </div>
    </div>
  );
}
