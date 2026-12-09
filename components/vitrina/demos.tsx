"use client";
// Demos de la vitrina. Todas siguen el mismo orden de lectura: evidencia (sin IA) →
// interpretación (IA) → lo que decide la evaluadora. Los datos llegan del servidor y son sintéticos.
import { useState } from "react";
import { Bars, Capa, Dots, Icon, Marked } from "./ui";

const bold = (s: string) =>
  s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") && p.endsWith("**") ? <b key={i}>{p.slice(2, -2)}</b> : p));

function Preguntas({ items }: { items: string[] }) {
  return (
    <ul className="vt-list">
      {items.map((q) => (
        <li key={q}><Icon name="ask" /><span>{q}</span></li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ HUMAN
type Disc = Record<"D" | "I" | "S" | "C", number>;
export interface HumanDemoProps {
  perfiles: { observado: Disc; proyectado: Disc; bajoPresion: Disc };
  ideal: Partial<Disc>;
  valores: Record<string, number>;
  pensante: Record<string, number>;
  lectura: { disc: string; valores: string; pensante: string };
  preguntas: string[];
}
const DISC = [
  { k: "D", n: "Dominancia", c: "#9c4a39" },
  { k: "I", n: "Influencia", c: "#b08a32" },
  { k: "S", n: "Estabilidad", c: "#3a7d5e" },
  { k: "C", n: "Cumplimiento", c: "#3f6390" },
] as const;
const PERFILES = [
  { k: "observado", n: "Observado", d: "Cómo se comporta en lo cotidiano." },
  { k: "proyectado", n: "Motivado", d: "Cómo cree que debe mostrarse." },
  { k: "bajoPresion", n: "Bajo presión", d: "Cómo responde cuando la exigencia sube." },
] as const;
const VALORES: [string, string][] = [["T", "Teórico"], ["E", "Económico"], ["A", "Estético"], ["S", "Social"], ["P", "Político"], ["R", "Regulatorio"]];
const PENSANTE: [string, string][] = [["A", "Análisis"], ["L", "Lógica"], ["V", "Visión"], ["I", "Intuición"]];

export function HumanDemo({ perfiles, ideal, valores, pensante, lectura, preguntas }: HumanDemoProps) {
  const [tab, setTab] = useState<"disc" | "valores" | "pensante">("disc");
  const [perfil, setPerfil] = useState<(typeof PERFILES)[number]["k"]>("bajoPresion");
  const pf = PERFILES.find((p) => p.k === perfil)!;
  return (
    <>
      <div className="vt-seg" role="group" aria-label="Instrumento">
        {([["disc", "Conducta (DISC)"], ["valores", "Valores"], ["pensante", "Pensamiento"]] as const).map(([k, n]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{n}</button>
        ))}
      </div>
      <div className="vt-stack">
        <Capa kind="ev">
          {tab === "disc" && (
            <>
              <div className="vt-seg" role="group" aria-label="Perfil" style={{ marginBottom: 18 }}>
                {PERFILES.map((p) => (
                  <button key={p.k} type="button" aria-pressed={perfil === p.k} onClick={() => setPerfil(p.k)}>{p.n}</button>
                ))}
              </div>
              <Bars items={DISC.map((f) => ({ key: f.k, label: f.n, value: perfiles[perfil][f.k], color: f.c, marker: ideal[f.k] }))} />
              <div className="vt-leg">
                <span>{pf.d}</span>
                <span><i />Perfil ideal del puesto</span>
              </div>
            </>
          )}
          {tab === "valores" && (
            <>
              <Bars items={VALORES.map(([k, n]) => ({ key: k, label: n, value: valores[k], color: valores[k] >= 49 ? "var(--teal)" : "#a9adb0", marker: 49 }))} />
              <div className="vt-leg"><span><i />Línea de corte del instrumento (49). Arriba de ella el valor es predominante.</span></div>
            </>
          )}
          {tab === "pensante" && (
            <>
              <Bars items={PENSANTE.map(([k, n]) => ({ key: k, label: n, value: pensante[k], color: "var(--teal-5)" }))} />
              <div className="vt-leg"><span>Cuatro estilos de 0 a 100. Los más altos indican por dónde decide primero.</span></div>
            </>
          )}
        </Capa>
        <Capa kind="ia">
          <div className="vt-prose"><p>{bold(lectura[tab])}</p></div>
        </Capa>
        <Capa kind="tu" title="Para tu entrevista">
          <Preguntas items={preguntas} />
          <p className="vt-note">La IA sugiere las preguntas. La lectura final y el dictamen son tuyos.</p>
        </Capa>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ Big Five
const B5: Record<string, { n: string; alto: string; bajo: string }> = {
  E: { n: "Extraversión", alto: "Busca el contacto, toma la palabra y se carga de energía con la gente.", bajo: "Prefiere el trabajo individual y la interacción en grupos pequeños." },
  A: { n: "Amabilidad", alto: "Coopera, confía y cuida la relación antes que ganar la discusión.", bajo: "Cuestiona, compite y defiende su postura aunque incomode." },
  C: { n: "Responsabilidad", alto: "Planea, cumple plazos y cuida el detalle sin que se lo pidan.", bajo: "Improvisa y se adapta, pero necesita estructura externa para el seguimiento." },
  ES: { n: "Estabilidad emocional", alto: "Mantiene la calma bajo tensión y se recupera pronto.", bajo: "La presión le afecta más y lo expresa." },
  O: { n: "Apertura", alto: "Le atraen las ideas nuevas y cambia de enfoque con facilidad.", bajo: "Prefiere lo probado y lo concreto." },
};

export function BigFiveDemo({ scores, cruce }: { scores: Record<string, number>; cruce: string }) {
  const [sel, setSel] = useState("E");
  const v = scores[sel];
  const banda = v >= 60 ? "alto" : v <= 40 ? "bajo" : "medio";
  return (
    <div className="vt-stack">
      <Capa kind="ev">
        <Bars items={Object.keys(B5).map((k) => ({ key: k, label: B5[k].n, value: scores[k], color: "var(--teal-5)", marker: 50 }))} selected={sel} onSelect={setSel} />
        <div className="vt-leg"><span><i />Punto medio de la escala (50). Toca un rasgo para ver qué describe.</span></div>
      </Capa>
      <Capa kind="ev" title={`${B5[sel].n}: ${Math.round(v)} de 100`}>
        <div className="vt-prose">
          <p>
            {banda === "medio"
              ? `Puntaje medio: muestra ambas tendencias según la situación. Alto: ${B5[sel].alto} Bajo: ${B5[sel].bajo}`
              : banda === "alto" ? B5[sel].alto : B5[sel].bajo}
          </p>
        </div>
        <p className="vt-note">Descripción estándar del rasgo. Es autoinforme: describe cómo se ve la persona, no cómo se desempeña.</p>
      </Capa>
      <Capa kind="ia" title="Cruce con HUMAN">
        <div className="vt-prose"><p>{cruce}</p></div>
      </Capa>
    </div>
  );
}

// ------------------------------------------------------------------ Assessment Center
export interface AcItem {
  id: string;
  tipo: "Charola" | "Caso";
  titulo: string;
  de?: string;
  cuerpo: string;
  accion?: string;
  respuesta: string;
  scores: { competencia: string; score: number; rationale: string; evidence: string[] }[];
}

export function AcDemo({ items }: { items: AcItem[] }) {
  const [sel, setSel] = useState(items[0].id);
  const [ajuste, setAjuste] = useState<Record<string, number>>({});
  const it = items.find((i) => i.id === sel)!;
  return (
    <div className="vt-two" style={{ marginTop: 16 }}>
      <div className="vt-pick" role="group" aria-label="Ejercicios">
        {items.map((i) => (
          <button key={i.id} type="button" aria-pressed={i.id === sel} onClick={() => setSel(i.id)}>
            <small>{i.tipo}{i.de ? ` · ${i.de}` : ""}</small>
            {i.titulo}
          </button>
        ))}
      </div>
      <div className="vt-stack" style={{ marginTop: 0 }}>
        <Capa kind="ev" title="Lo que recibió y lo que respondió">
          <p className="vt-lead" style={{ margin: 0, color: "var(--ink)" }}>{it.cuerpo}</p>
          <blockquote className="vt-quote" style={{ marginTop: 14 }}>
            <Marked text={it.respuesta} quotes={it.scores.flatMap((s) => s.evidence)} />
            <cite>{it.accion ? `Acción elegida: ${it.accion}. ` : ""}Respuesta textual de la candidata.</cite>
          </blockquote>
        </Capa>
        {it.scores.map((s) => {
          const key = `${it.id}:${s.competencia}`;
          const mine = ajuste[key];
          return (
            <div key={key} className="vt-stack" style={{ marginTop: 0 }}>
              <Capa kind="ia" title={s.competencia}>
                <div className="vt-score"><Dots value={s.score} /> {s.score} de 5</div>
                <p className="vt-prose" style={{ marginTop: 8 }}>{s.rationale}</p>
              </Capa>
              <Capa kind="tu" title="Tu puntaje">
                <div className="vt-score">
                  <span className="vt-dots vt-dots--tu" role="group" aria-label={`Tu puntaje en ${s.competencia}`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" className={n <= (mine ?? s.score) ? "f" : ""} aria-label={`${n} de 5`} aria-pressed={(mine ?? s.score) === n} onClick={() => setAjuste({ ...ajuste, [key]: n })} />
                    ))}
                  </span>
                  {mine != null && mine !== s.score ? `${mine} de 5 · corregido por ti` : "Confirma o corrige"}
                </div>
              </Capa>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ CV
export interface CvDemoProps {
  cvText: string;
  dims: { key: string; name: string; weight: number; score: number; note: string; evidence: string[] }[];
  congruencias: string[];
  discrepancias: string[];
  explorar: string[];
}

export function CvDemo({ cvText, dims, congruencias, discrepancias, explorar }: CvDemoProps) {
  const [sel, setSel] = useState(dims.find((d) => d.evidence.some((e) => cvText.includes(e)))?.key ?? dims[0].key);
  const d = dims.find((x) => x.key === sel)!;
  return (
    <>
      <div className="vt-two" style={{ marginTop: 16 }}>
        <div className="vt-pick" role="group" aria-label="Dimensiones del CV">
          {dims.map((x) => (
            <button key={x.key} type="button" aria-pressed={x.key === sel} onClick={() => setSel(x.key)}>
              <small>Peso {x.weight}%</small>
              <span style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>{x.name}<Dots value={x.score} /></span>
            </button>
          ))}
        </div>
        <div className="vt-stack" style={{ marginTop: 0 }}>
          <Capa kind="ev" title="El CV, con la evidencia resaltada">
            <div className="vt-prose" style={{ whiteSpace: "pre-line", fontSize: 15 }}>
              <Marked text={cvText} quotes={d.evidence} />
            </div>
          </Capa>
          <Capa kind="ia" title={d.name}>
            <div className="vt-score"><Dots value={d.score} /> {d.score} de 5</div>
            <p className="vt-prose" style={{ marginTop: 8 }}>{d.note}</p>
          </Capa>
        </div>
      </div>
      <div className="vt-stack">
        <Capa kind="ia" title="Trayectoria frente a perfil HUMAN">
          <div className="vt-quien" style={{ marginTop: 0, gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
            <div>
              <div className="vt-over" style={{ marginBottom: 8 }}>Se confirman</div>
              <ul className="vt-list">{congruencias.map((c) => <li key={c}><Icon name="check" /><span>{c}</span></li>)}</ul>
            </div>
            <div>
              <div className="vt-over" style={{ marginBottom: 8 }}>Sin evidencia</div>
              <ul className="vt-list">{discrepancias.map((c) => <li key={c}><Icon name="eye" /><span>{c}</span></li>)}</ul>
            </div>
          </div>
        </Capa>
        <Capa kind="tu" title="Para tu entrevista">
          <Preguntas items={explorar} />
        </Capa>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ Conversación de muestra (voz)
export interface VozScore { competencia: string; score: number; rationale: string; evidence: string[] }

export function Transcripcion({ turnos, colaborador, scores }: { turnos: { role: "agent" | "user"; text: string }[]; colaborador: string; scores: VozScore[] }) {
  const [n, setN] = useState(4);
  const tagFor = (text: string) => scores.filter((s) => s.evidence.some((e) => text.includes(e))).map((s) => s.competencia);
  const all = n >= turnos.length;
  return (
    <div className="vt-stack">
      <Capa kind="ev" title="Transcripción de la llamada">
        <div style={{ display: "grid", gap: 10 }}>
          {turnos.slice(0, n).map((t, i) => {
            const tags = t.role === "user" ? tagFor(t.text) : [];
            return (
              <div key={i} className={`vt-turn vt-turn--${t.role === "user" ? "u" : "a"}`}>
                <small>{t.role === "user" ? "Candidata, como jefa" : `${colaborador}, simulado`}</small>
                <span>{t.text}</span>
                {tags.length > 0 && <span className="tg">Evidencia de: {tags.join(", ")}</span>}
              </div>
            );
          })}
        </div>
        <div className="no-print" style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
          {!all && <button type="button" className="vt-btn vt-btn--solid" onClick={() => setN(Math.min(turnos.length, n + 2))}>Siguiente intercambio <Icon name="next" /></button>}
          {!all && <button type="button" className="vt-btn" onClick={() => setN(turnos.length)}>Ver completa</button>}
        </div>
      </Capa>
      {all && <Puntajes scores={scores} />}
    </div>
  );
}

export function Puntajes({ scores, resumen }: { scores: VozScore[]; resumen?: string }) {
  return (
    <Capa kind="ia" title="Puntaje por competencia">
      {resumen && <p className="vt-prose" style={{ marginBottom: 16 }}>{resumen}</p>}
      <div style={{ display: "grid", gap: 16 }}>
        {scores.map((s) => (
          <div key={s.competencia}>
            <div className="vt-score" style={{ justifyContent: "space-between", fontFamily: "inherit" }}>
              <b style={{ fontWeight: 600 }}>{s.competencia}</b>
              <span className="vt-score"><Dots value={s.score} /> {s.score} de 5</span>
            </div>
            <p className="vt-prose" style={{ marginTop: 4 }}>{s.rationale}</p>
            {s.evidence[0] && <blockquote className="vt-quote" style={{ marginTop: 6, fontSize: 15 }}>«{s.evidence[0]}»</blockquote>}
          </div>
        ))}
      </div>
    </Capa>
  );
}

// ------------------------------------------------------------------ Reporte integrado
export interface MetodoPanel {
  key: string;
  nombre: string;
  titular: string;
  evidencia: string[];
  lectura: string;
  href: string;
}

export function ReporteMetodos({ metodos }: { metodos: MetodoPanel[] }) {
  const [sel, setSel] = useState(metodos[0].key);
  const m = metodos.find((x) => x.key === sel)!;
  return (
    <div className="vt-two" style={{ marginTop: 16 }}>
      <div className="vt-pick" role="group" aria-label="Métodos">
        {metodos.map((x) => (
          <button key={x.key} type="button" aria-pressed={x.key === sel} onClick={() => setSel(x.key)}>
            <small>{x.nombre}</small>
            {x.titular}
          </button>
        ))}
      </div>
      <div className="vt-stack" style={{ marginTop: 0 }}>
        <Capa kind="ev">
          <ul className="vt-list">{m.evidencia.map((e) => <li key={e}><Icon name="check" /><span>{e}</span></li>)}</ul>
        </Capa>
        <Capa kind="ia">
          <div className="vt-prose"><p>{bold(m.lectura)}</p></div>
          <a href={m.href} className="vt-btn no-print" style={{ marginTop: 14 }}>Ver el detalle de {m.nombre} <Icon name="next" /></a>
        </Capa>
      </div>
    </div>
  );
}

export function Dictamen({ evaluadora }: { evaluadora: string }) {
  const [txt, setTxt] = useState("");
  return (
    <Capa kind="tu" title="Dictamen de la evaluadora">
      <label htmlFor="vt-dictamen" className="vt-prose" style={{ display: "block", marginBottom: 10 }}>
        Este campo siempre llega vacío. Aivals no recomienda contratar ni descartar: la conclusión es tuya y lleva tu firma.
      </label>
      <textarea id="vt-dictamen" className="vt-input vt-textarea" value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Escribe aquí tu conclusión para el cliente." />
      <p className="vt-note">{evaluadora} · En esta muestra lo que escribas no se guarda.</p>
      <button type="button" className="vt-btn no-print" style={{ marginTop: 12 }} onClick={() => window.print()}><Icon name="print" /> Imprimir o guardar en PDF</button>
    </Capa>
  );
}
