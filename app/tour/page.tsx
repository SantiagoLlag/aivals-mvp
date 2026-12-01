import Link from "next/link";
import { getServerT } from "@/lib/i18n-server";
import { demoPublicUrl, isDemoMode } from "@/lib/demo/mode";
import { DEMO_FEATURED_CANDIDATE_ID } from "@/lib/demo/ids";

export function generateMetadata() {
  const { t } = getServerT();
  return { title: t("Aivals — Conoce el proyecto", "Aivals — Discover the project") };
}

// Enlaces de exploración (demo en vivo)
const REPORTE_COMPLETO = "/reporte/eb668bdf-7c31-41a2-9af4-3dbdf900438f?tour=1"; // Carlos Silva: HUMAN + CV + AC + voz (tour guiado)
const EXPERIENCIA_CANDIDATO = "/test/6fcfaaf49621";                       // Invitada (demo)
const PANEL = "/";
const NUEVO = "/proceso/new";

// Destino de los enlaces de exploración:
//  - En la demo pública (DEMO_MODE=1): rutas locales con los ids SINTÉTICOS de lib/demo; el
//    flujo del candidato no se enlaza porque está cerrado.
//  - Fuera de la demo con DEMO_PUBLIC_URL (https): reporte, panel y nuevo proceso apuntan a la
//    demo, que se ve sin cuenta. El enlace del candidato no cambia.
//  - Sin DEMO_PUBLIC_URL: los enlaces de siempre.
function exploreLinks() {
  if (isDemoMode()) {
    return { demo: true, report: `/reporte/${DEMO_FEATURED_CANDIDATE_ID}?tour=1`, panel: "/", nuevo: "/proceso/new", candidato: null };
  }
  const base = demoPublicUrl(process.env.DEMO_PUBLIC_URL);
  if (base) {
    return { demo: true, report: `${base}/reporte/${DEMO_FEATURED_CANDIDATE_ID}?tour=1`, panel: `${base}/`, nuevo: `${base}/proceso/new`, candidato: EXPERIENCIA_CANDIDATO };
  }
  return { demo: false, report: REPORTE_COMPLETO, panel: PANEL, nuevo: NUEVO, candidato: EXPERIENCIA_CANDIDATO };
}

export default function TourPage() {
  const { t } = getServerT();
  const L = exploreLinks();
  return (
    <div className="-mt-8">
      {/* HERO */}
      <section className="relative overflow-hidden text-center py-16 px-5">
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-accentSoft/60 to-transparent" />
        <div className="mx-auto h-16 w-16 rounded-2xl bg-accent text-white grid place-items-center text-3xl font-bold anim-float shadow-sm">A</div>
        <h1 className="text-4xl font-bold tracking-tight mt-5 anim-fadeup">{t("Bienvenida a Aivals", "Welcome to Aivals")}</h1>
        <p className="text-lg text-neutral-600 mt-3 max-w-xl mx-auto anim-fadeup" style={{ animationDelay: "90ms" }}>
          {t("Evaluación de talento", "Talent assessment")} <b>{t("potenciada por IA", "powered by AI")}</b>. {t("La inteligencia artificial", "Artificial intelligence")} <b>{t("amplifica", "amplifies")}</b> {t("al psicólogo — nunca lo reemplaza.", "the psychologist — it never replaces them.")}
        </p>
        <div className="mt-7 flex flex-wrap gap-2 justify-center anim-fadeup" style={{ animationDelay: "180ms" }}>
          <a href="#explorar" className="btn-primary anim-pulse">{t("Explorar la demo ↓", "Explore the demo ↓")}</a>
          <Link href={L.panel} className="btn-ghost">{t("Ir al panel", "Go to dashboard")}</Link>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-5 pb-16 space-y-14">
        {/* QUÉ ES */}
        <section className="anim-fadeup">
          <h2 className="text-xl font-bold">{t("¿Qué resuelve?", "What does it solve?")}</h2>
          <p className="text-sm text-neutral-700 mt-2 leading-relaxed">
            {t("Una evaluación de talento tradicional es", "A traditional talent assessment is")} <b>{t("fragmentada, lenta e inconsistente", "fragmented, slow and inconsistent")}</b> {t("(cada prueba en su plataforma, horas de integración manual, dos evaluadores con conclusiones distintas). Aivals la convierte en una evaluación", "(each test on its own platform, hours of manual integration, two evaluators reaching different conclusions). Aivals turns it into an assessment that is")} <b>{t("profunda, consistente y trazable", "deep, consistent and traceable")}</b>{t(": el psicólogo crea un proceso, el candidato completa las actividades por un link único, y la IA interpreta todo en un reporte — que el psicólogo revisa y ajusta.", ": the psychologist creates a process, the candidate completes the activities through a single link, and the AI interprets everything in a report — which the psychologist reviews and adjusts.")} <b>{t("La IA es insumo, nunca veredicto.", "AI is input, never verdict.")}</b>
          </p>
        </section>

        {/* LAS 4 VERTICALES */}
        <section>
          <h2 className="text-xl font-bold anim-fadeup">{t("Cuatro formas de evaluar, en un solo lugar", "Four ways to assess, all in one place")}</h2>
          <div className="grid sm:grid-cols-2 gap-3 mt-4">
            {[
              { e: "🧠", t: "Prueba HUMAN", tEn: "HUMAN Test", d: "Test psicométrico propietario: comportamiento (DISC), motivadores (Valores) y estilo de pensamiento. Motor determinista, 100% exacto.", dEn: "Proprietary psychometric test: behavior (DISC), motivators (Values) and thinking style. Deterministic engine, 100% accurate." },
              { e: "📥", t: "Assessment Center", tEn: "Assessment Center", d: "Bandeja de entrada simulada + situaciones del puesto. Mide conducta real con el método GENTZA (ORCSE, escala 1–5).", dEn: "Simulated inbox + role situations. Measures real behavior with the GENTZA method (ORCSE, 1–5 scale)." },
              { e: "📄", t: "CV / Evidencias", tEn: "Résumé / Evidence", d: "Evalúa el CV contra el puesto y lo cruza con HUMAN (triangulación rasgo ↔ evidencia).", dEn: "Evaluates the résumé against the role and cross-references it with HUMAN (trait ↔ evidence triangulation)." },
              { e: "📞", t: "Role-play por voz", tEn: "Voice role-play", d: "Una llamada en vivo con un colaborador de IA; se califica la conducta conversacional. Hecho con ElevenLabs.", dEn: "A live call with an AI team member; conversational behavior is scored. Built with ElevenLabs." },
            ].map((v, i) => (
              <div key={v.t} className="card anim-pop" style={{ animationDelay: `${i * 90}ms` }}>
                <div className="text-3xl">{v.e}</div>
                <div className="font-semibold mt-1">{t(v.t, v.tEn)}</div>
                <p className="text-sm text-neutral-600 mt-1 leading-relaxed">{t(v.d, v.dEn)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CÓMO FUNCIONA */}
        <section>
          <h2 className="text-xl font-bold anim-fadeup">{t("Cómo funciona el flujo", "How the flow works")}</h2>
          <div className="mt-4 space-y-3">
            {[
              { n: "1", t: "El psicólogo crea un proceso", tEn: "The psychologist creates a process", d: "Pega la descripción del puesto y la empresa. La IA (Evaluador UNO) genera el perfil de referencia ideal — el ancla de compatibilidad.", dEn: "Paste the job description and the company. The AI (Evaluator ONE) generates the ideal reference profile — the compatibility anchor." },
              { n: "2", t: "El candidato entra por un link único", tEn: "The candidate enters through a single link", d: "Da su consentimiento y completa las actividades, solo y a su ritmo, sin un evaluador presente.", dEn: "They give their consent and complete the activities, alone and at their own pace, with no evaluator present." },
              { n: "3", t: "La IA interpreta y triangula", tEn: "The AI interprets and triangulates", d: "Calcula puntajes exactos, redacta la interpretación y cruza las fuentes. El psicólogo recibe un reporte editable y decide.", dEn: "It computes exact scores, drafts the interpretation and cross-references the sources. The psychologist receives an editable report and decides." },
            ].map((s, i) => (
              <div key={s.n} className="flex gap-4 items-start card anim-fadeup" style={{ animationDelay: `${i * 90}ms` }}>
                <div className="flex-none h-8 w-8 rounded-full bg-accent text-white grid place-items-center font-bold text-sm">{s.n}</div>
                <div>
                  <div className="font-semibold text-sm">{t(s.t, s.tEn)}</div>
                  <p className="text-sm text-neutral-600 mt-0.5 leading-relaxed">{t(s.d, s.dEn)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* EXPLORAR */}
        <section id="explorar" className="scroll-mt-4">
          <h2 className="text-xl font-bold anim-fadeup">{t("Explóralo tú misma", "Explore it yourself")}</h2>
          <p className="text-sm text-neutral-600 mt-1 anim-fadeup">
            {L.demo
              ? t("El reporte y el panel abren la demo pública: el producto real con datos sintéticos, en solo lectura y sin cuenta. Empieza por el reporte para ver el resultado final.", "The report and the dashboard open the public demo: the real product with synthetic data, read-only and with no account. Start with the report to see the final result.")
              : t("Todo lo de abajo es la demo real, en vivo. Empieza por el reporte para ver el resultado final.", "Everything below is the real, live demo. Start with the report to see the final result.")}
          </p>
          <div className="grid sm:grid-cols-2 gap-3 mt-4">
            <Explore href={L.report} emoji="📊" title={t("Reporte completo — tour guiado", "Full report — guided tour")} badge={t("Empieza aquí", "Start here")}
              desc={t("Un candidato evaluado con las 4 verticales. Se abre con un recorrido paso a paso que explica, sección por sección, cómo se generó cada parte y cómo la IA la analiza.", "A candidate assessed with all 4 verticals. It opens with a step-by-step walkthrough that explains, section by section, how each part was generated and how the AI analyzes it.")} primary />
            {L.candidato ? (
              <Explore href={L.candidato} emoji="🎤" title={t("Vívelo como candidato", "Experience it as a candidate")}
                desc={t("Abre el link de un candidato y prueba las actividades (incluida la llamada por voz — necesita micrófono). Así lo experimenta el evaluado.", "Open a candidate's link and try the activities (including the voice call — needs a microphone). This is how the assessed person experiences it.")} />
            ) : (
              <div className="card opacity-70">
                <span className="text-2xl">🎤</span>
                <div className="font-semibold mt-2">{t("Vívelo como candidato", "Experience it as a candidate")}</div>
                <p className="text-sm text-neutral-600 mt-1 leading-relaxed">{t("No disponible en la demo pública: responder las actividades guardaría datos y usaría IA y voz.", "Not available in the public demo: answering the activities would store data and use AI and voice.")}</p>
              </div>
            )}
            <Explore href={L.panel} emoji="🧑‍⚕️" title={t("El panel del psicólogo", "The psychologist's dashboard")}
              desc={t("Donde se crean los procesos, se agregan candidatos y se generan los reportes.", "Where processes are created, candidates are added and reports are generated.")} />
            <Explore href={L.nuevo} emoji="✨" title={t("Crea un proceso", "Create a process")}
              desc={L.demo
                ? t("Mira el formulario donde se pega un puesto y una empresa para que la IA arme el perfil de referencia (en la demo no se crean procesos).", "See the form where a role and a company are pasted so the AI builds the reference profile (no processes are created in the demo).")
                : t("Pega un puesto y una empresa y mira cómo la IA arma el perfil de referencia y los ejercicios.", "Paste a role and a company and watch the AI build the reference profile and the exercises.")} />
          </div>
        </section>

        <p className="text-center text-xs text-neutral-400 anim-fadeup">
          {t("MVP en vivo · Next.js + Supabase + Claude + ElevenLabs · evaluación human-in-the-loop", "Live MVP · Next.js + Supabase + Claude + ElevenLabs · human-in-the-loop assessment")}
        </p>
      </div>
    </div>
  );
}

function Explore({ href, emoji, title, desc, badge, primary }: {
  href: string; emoji: string; title: string; desc: string; badge?: string; primary?: boolean;
}) {
  return (
    <Link href={href} className={`card block transition hover:shadow-md hover:-translate-y-0.5 ${primary ? "border-accent ring-1 ring-accent/20" : ""}`}>
      <div className="flex items-center gap-2">
        <span className="text-2xl">{emoji}</span>
        {badge && <span className="text-[10px] uppercase tracking-wide bg-accent text-white px-2 py-0.5 rounded-full">{badge}</span>}
      </div>
      <div className="font-semibold mt-2">{title} <span className="text-accent">→</span></div>
      <p className="text-sm text-neutral-600 mt-1 leading-relaxed">{desc}</p>
    </Link>
  );
}
