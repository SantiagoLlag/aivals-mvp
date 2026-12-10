"use client";
// Resultado visual de la entrevistadora (FF_VITRINA_ENTREVISTA_VISUAL). Tres capas en el orden de
// siempre: cifras contadas sin IA, mapa de evidencia que propone la IA y dictamen de la evaluadora.
// La transcripción no se muestra: se descarga. Sin puntaje global ni veredicto.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Capa, Dots, Icon } from "./ui";
import AcVoz from "./AcVoz";

export type EntScore = { competencia: string; score: number; rationale: string; evidence: string[]; star?: { s: boolean; a: boolean; r: boolean } };
export type EntResult = { transcript: { role: "agent" | "user"; text: string }[]; durationSecs?: number | null; resumen: string; scores: EntScore[]; pendientes: string[]; calificado: boolean };
type Props = {
  res: EntResult;
  puesto: { slug: string; puesto: string; empresa: string };
  entrevistadora: string;
  voz: { k: string; nombre: string; candidata: string } | null;
  onReset: () => void;
};

// La escala describe qué tan completa es la evidencia (método STAR), no a la persona.
const ESCALA = [
  "Sin evidencia o respuesta hipotética",
  "Opinión general, sin un caso concreto",
  "Ejemplo real pero incompleto",
  "Ejemplo específico, le falta un elemento menor",
  "Ejemplo completo, con resultado medible",
];
const STAR = [
  { k: "s", letra: "S", nombre: "Situación", que: "Un caso concreto, con contexto" },
  { k: "a", letra: "A", nombre: "Acción", que: "Lo que hizo la persona, en primera persona" },
  { k: "r", letra: "R", nombre: "Resultado", que: "Qué pasó después, de preferencia con cifra" },
] as const;

const palabras = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export default function EntrevistaResultado({ res, puesto, entrevistadora, voz, onReset }: Props) {
  const cifras = useMemo(() => {
    const resp = res.transcript.filter((t) => t.role === "user").map((t) => palabras(t.text));
    const tu = resp.reduce((a, b) => a + b, 0);
    const ella = res.transcript.filter((t) => t.role === "agent").reduce((a, t) => a + palabras(t.text), 0);
    return { resp, tu, ella, pct: tu + ella ? Math.round((tu / (tu + ella)) * 100) : 0, max: Math.max(1, ...resp) };
  }, [res.transcript]);
  const [sel, setSel] = useState(0);
  const s = res.scores[sel];

  function descargar() {
    const lineas = [
      `Entrevista de demostración · ${puesto.puesto} · ${puesto.empresa}`,
      "Transcripción automática de la llamada. No se guarda en Aivals.",
      "",
      ...res.transcript.map((t) => `${t.role === "user" ? "CANDIDATA" : `${entrevistadora.toUpperCase()} (entrevistadora virtual)`}: ${t.text}\n`),
    ];
    const url = URL.createObjectURL(new Blob([lineas.join("\n")], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `entrevista-${puesto.slug}.txt`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <Capa kind="ev" title="La entrevista en cifras">
        <dl className="vt-entc">
          <div><dt>Duración</dt><dd>{res.durationSecs ? `${mmss(res.durationSecs)} min` : "Sin dato"}</dd></div>
          <div><dt>Tus respuestas</dt><dd>{cifras.resp.length}</dd></div>
          <div><dt>Palabras tuyas</dt><dd>{cifras.tu}</dd></div>
        </dl>
        <div className="vt-entg">
          <figure>
            <figcaption>Quién tuvo la palabra</figcaption>
            <div className="vt-reparto" role="img" aria-label={`Tú ${cifras.pct} por ciento, ${entrevistadora} ${100 - cifras.pct} por ciento, medido en palabras`}>
              <i style={{ width: `${cifras.pct}%` }} />
            </div>
            <div className="vt-reparto__l"><span><b>{cifras.pct}%</b> tú, como candidata</span><span><b>{100 - cifras.pct}%</b> {entrevistadora}</span></div>
          </figure>
          <figure>
            <figcaption>Largo de cada respuesta, en orden</figcaption>
            <div className="vt-ritmo" role="img" aria-label={`Palabras por respuesta: ${cifras.resp.join(", ")}`}>
              {cifras.resp.map((n, i) => <i key={i} style={{ height: `${Math.max(6, (n / cifras.max) * 100)}%` }} title={`Respuesta ${i + 1}: ${n} palabras`} />)}
            </div>
            <div className="vt-reparto__l"><span>Primera</span><span>La más larga: <b>{cifras.max}</b> palabras</span><span>Última</span></div>
          </figure>
        </div>
        <div className="vt-entdl">
          <button type="button" className="vt-btn" onClick={descargar}><Icon name="down" /> Descargar la transcripción</button>
          <span className="vt-note" style={{ margin: 0 }}>Texto completo, palabra por palabra. Aquí solo ves las frases que sustentan cada lectura.</span>
        </div>
      </Capa>

      {voz && (
        <AcVoz
          tipo="resultados" k={voz.k} nombre={voz.nombre}
          titulo={`${voz.nombre} te explica el resultado por voz`}
          texto="Te dice cómo leer el mapa y qué propone la IA en cada competencia. No da veredicto: el dictamen es tuyo."
          boton="Escuchar la explicación"
          endpoint="/api/vitrina/entrevista/voz/start"
          payload={{ puesto: puesto.slug, nombre: voz.candidata, cifras: { durationSecs: res.durationSecs ?? null, respuestas: cifras.resp.length, pctCandidata: cifras.pct }, resultado: { resumen: res.resumen, scores: res.scores, pendientes: res.pendientes } }}
        />
      )}

      {res.calificado && s ? (
        <Capa kind="ia" title="Mapa de evidencia">
          {res.resumen && <p className="vt-prose">{res.resumen}</p>}
          <Mapa centro={puesto.puesto} scores={res.scores} sel={sel} onSel={setSel} />
          <p className="vt-mapa__ley">
            <span><Dots value={3} /> nivel de evidencia que propone la IA</span>
            <span><span className="vt-star"><i className="f">S</i><i className="f">A</i><i>R</i></span> situación, acción y resultado que sí aparecieron</span>
          </p>

          <div className="vt-entd" aria-live="polite">
            <h3>{s.competencia}</h3>
            <div className="vt-entd__g">
              <div>
                <div className="vt-over">Escalera de evidencia</div>
                <div className="vt-esc" role="img" aria-label={`Nivel ${s.score} de 5`}>
                  {[1, 2, 3, 4, 5].map((n) => <i key={n} className={n === s.score ? "on" : n < s.score ? "pas" : ""} style={{ height: `${n * 20}%` }}><b>{n}</b></i>)}
                </div>
                <p className="vt-esc__t"><b>Nivel {s.score} de 5.</b> {ESCALA[s.score - 1]}.</p>
                {s.score < 5 && <p className="vt-esc__t sig">Siguiente escalón: {ESCALA[s.score].toLowerCase()}.</p>}
              </div>
              <div>
                <div className="vt-over">Partes del ejemplo</div>
                {s.star ? (
                  <ul className="vt-starl">
                    {STAR.map((x) => {
                      const ok = s.star![x.k];
                      return (
                        <li key={x.k} className={ok ? "f" : ""}>
                          <i aria-hidden="true">{x.letra}</i>
                          <span><b>{x.nombre}</b> {ok ? "sí apareció" : "no apareció"}<small>{x.que}</small></span>
                        </li>
                      );
                    })}
                  </ul>
                ) : <p className="vt-note">Esta lectura no trae el desglose por partes.</p>}
              </div>
            </div>
            <div className="vt-over" style={{ marginTop: 18 }}>En qué se apoya</div>
            {s.evidence.length > 0
              ? s.evidence.slice(0, 2).map((e) => <blockquote key={e} className="vt-quote" style={{ marginTop: 8 }}>«{e}»<cite>Tú, como candidata</cite></blockquote>)
              : <p className="vt-note" style={{ marginTop: 6 }}>No hubo una frase que citar en esta competencia.</p>}
            <p className="vt-prose" style={{ marginTop: 12 }}>{s.rationale}</p>
          </div>
        </Capa>
      ) : <p className="vt-note">{res.resumen}</p>}

      {res.pendientes.length > 0 && (
        <Capa kind="ia" title="Qué falta explorar">
          <ol className="vt-ent-pend">{res.pendientes.map((q) => <li key={q}>{q}</li>)}</ol>
        </Capa>
      )}

      <Capa kind="tu" title="El dictamen es de la evaluadora">
        <p className="vt-prose">El nivel mide qué tan completa es la evidencia que dio la persona, no si es apta para el puesto. Un nivel bajo dice que falta preguntar. La evaluadora confirma o corrige cada lectura y decide qué explora en su propia entrevista.</p>
        <button type="button" className="vt-btn" style={{ marginTop: 12 }} onClick={onReset}>Hacer otra entrevista</button>
      </Capa>
    </>
  );
}

// Mapa mental: el puesto al centro y una rama por competencia. Cada rama es un botón que abre su
// detalle. En pantallas angostas se vuelve un tronco vertical.
function Mapa({ centro, scores, sel, onSel }: { centro: string; scores: EntScore[]; sel: number; onSel: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const medir = () => {
    const el = box.current;
    if (!el) return;
    const c = el.querySelector<HTMLElement>(".vt-mapa__c");
    const nodos = Array.from(el.querySelectorAll<HTMLElement>(".vt-mapa__n"));
    if (!c || getComputedStyle(el).getPropertyValue("--mapa") .trim() === "col") { setPaths([]); return; }
    const o = el.getBoundingClientRect();
    const cr = c.getBoundingClientRect();
    setPaths(nodos.map((n) => {
      const r = n.getBoundingClientRect();
      const izq = r.left < cr.left;
      const x1 = (izq ? cr.left : cr.right) - o.left, y1 = cr.top + cr.height / 2 - o.top;
      const x2 = (izq ? r.right : r.left) - o.left, y2 = r.top + r.height / 2 - o.top;
      const m = (x1 + x2) / 2;
      return `M${x1.toFixed(1)} ${y1.toFixed(1)} C${m.toFixed(1)} ${y1.toFixed(1)}, ${m.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    }));
  };
  useLayoutEffect(medir, [scores]);
  useEffect(() => {
    const ro = new ResizeObserver(medir);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="vt-mapa" ref={box} role="group" aria-label="Mapa de evidencia por competencia">
      <svg aria-hidden="true">{paths.map((d, i) => <path key={i} d={d} className={i === sel ? "on" : ""} />)}</svg>
      <div className="vt-mapa__c" style={{ gridRow: `1 / span ${Math.ceil(scores.length / 2)}` }}><small>Puesto</small>{centro}</div>
      {scores.map((x, i) => (
        <button key={x.competencia} type="button" className="vt-mapa__n" aria-pressed={i === sel} onClick={() => onSel(i)} style={{ gridColumn: i % 2 === 0 ? 1 : 3, gridRow: Math.floor(i / 2) + 1 }}>
          <b>{x.competencia}</b>
          <span className="fila">
            <Dots value={x.score} />
            {x.star && <span className="vt-star" role="img" aria-label={`Situación ${x.star.s ? "sí" : "no"}, acción ${x.star.a ? "sí" : "no"}, resultado ${x.star.r ? "sí" : "no"}`}>{STAR.map((y) => <i key={y.k} className={x.star![y.k] ? "f" : ""}>{y.letra}</i>)}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
