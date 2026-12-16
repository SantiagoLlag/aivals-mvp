"use client";
// Demo en vivo del Assessment Center (FF_VITRINA_AC_DEMO). La visitante resuelve la charola
// como candidata y después ve su resultado como evaluadora, en las tres capas de siempre:
// evidencia (sin IA), interpretación (la propone la IA) y dictamen (lo decide ella).
// La propuesta de la IA solo se pide si la pantalla se abrió con la clave de sesión (?k=...);
// sin ella el demo funciona completo y la evaluadora califica con la rúbrica.
import { useEffect, useMemo, useRef, useState } from "react";
import { Capa, Dots, Icon, Marked } from "./ui";
import AcVoz from "./AcVoz";
import {
  AC_DEMO_ACCIONES, AC_DEMO_BLUEPRINT, AC_DEMO_COMPETENCIAS, AC_DEMO_EJERCICIOS, AC_DEMO_MAX_CHARS, AC_DEMO_MIN, AC_DEMO_MOMENTOS, AC_DEMO_PUESTO,
  respondido, type AcDemoRespuestas, type AcDemoResultado,
} from "@/lib/vitrina/ac-demo";

type Fase = "intro" | "run" | "scoring" | "done";
const LS_K = "vt_voz_k"; // misma clave de sesión guiada que la llamada de voz
const LS = "vt_ac_demo_v1";
const EJ = AC_DEMO_EJERCICIOS;

// Qué ejercicios se diseñaron para observar cada competencia (viene del ejercicio, no de la IA).
const OBSERVA: Record<string, string[]> = Object.fromEntries(
  AC_DEMO_COMPETENCIAS.map((c) => [
    c.key,
    [
      ...AC_DEMO_BLUEPRINT.charola.items.filter((i) => i.competencias.includes(c.key)).map((i) => i.id),
      ...AC_DEMO_BLUEPRINT.sjt.escenarios.filter((s) => s.competencia === c.key).map((s) => s.id),
    ],
  ]),
);

type Voz = { guia: string; resultados: string } | null; // nombres de las guías de voz, o null si no hay

export default function AcLive({ configured, voz = null, abierta = false }: { configured: boolean; voz?: Voz; abierta?: boolean }) {
  const [k, setK] = useState<string | null>(null);
  const [fase, setFase] = useState<Fase>("intro");
  const [idx, setIdx] = useState(0);
  const [resp, setResp] = useState<AcDemoRespuestas>({});
  const [inicio, setInicio] = useState<number | null>(null);
  const [minutos, setMinutos] = useState<number | null>(null);
  const [res, setRes] = useState<AcDemoResultado | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const hydrated = useRef(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const q = url.searchParams.get("k");
    if (q) {
      try { window.localStorage.setItem(LS_K, q); } catch {}
      url.searchParams.delete("k");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    let stored: string | null = q;
    try { stored = stored ?? window.localStorage.getItem(LS_K); } catch {}
    setK(stored ?? (abierta ? "abierta" : null));
    try {
      const s = JSON.parse(window.localStorage.getItem(LS) ?? "null");
      if (s && typeof s === "object") {
        if (s.resp && typeof s.resp === "object") setResp(s.resp);
        if (typeof s.idx === "number" && s.idx >= 0 && s.idx < EJ.length) setIdx(s.idx);
        if (typeof s.inicio === "number") setInicio(s.inicio);
        if (s.fase === "run") setFase("run");
      }
    } catch {}
    hydrated.current = true;
  }, []);

  useEffect(() => {
    if (!hydrated.current || fase === "scoring" || fase === "done") return;
    try { window.localStorage.setItem(LS, JSON.stringify({ resp, idx, inicio, fase })); } catch {}
  }, [resp, idx, inicio, fase]);

  const subir = () => top.current?.scrollIntoView({ block: "start" });
  const hechos = EJ.filter((e) => respondido(e, resp[e.id])).length;
  const e = EJ[idx];
  const r = resp[e.id] ?? { texto: "" };
  const set = (patch: Partial<typeof r>) => setResp((m) => ({ ...m, [e.id]: { ...(m[e.id] ?? { texto: "" }), ...patch } }));
  const ir = (i: number) => { setIdx(i); subir(); };

  function empezar() {
    if (!inicio) setInicio(Date.now());
    setFase("run");
    subir();
  }

  async function terminar() {
    setAviso(null);
    setMinutos(inicio ? Math.max(1, Math.round((Date.now() - inicio) / 60000)) : null);
    subir();
    if (!(configured && k)) { setRes(null); setFase("done"); return; }
    setFase("scoring");
    try {
      const rq = await fetch("/api/vitrina/ac/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ k, respuestas: resp }) });
      const j = await rq.json().catch(() => ({}));
      if (!rq.ok) throw new Error(j.error || "sin propuesta");
      const out = j as AcDemoResultado;
      setRes(out.calificado ? out : null);
      if (!out.calificado) setAviso("La IA no pudo proponer puntajes esta vez. Tu resultado está completo en lo demás: puedes calificar con la rúbrica.");
    } catch {
      setRes(null);
      setAviso("La IA no pudo proponer puntajes esta vez. Tu resultado está completo en lo demás: puedes calificar con la rúbrica.");
    }
    setFase("done");
  }

  function reiniciar() {
    try { window.localStorage.removeItem(LS); } catch {}
    setResp({}); setIdx(0); setInicio(null); setMinutos(null); setRes(null); setAviso(null); setFase("intro");
    subir();
  }

  return (
    <div ref={top} className="vt-acx">
      {fase === "intro" && (
        <div className="vt-stack">
          <Capa kind="ev" title="El puesto que vas a ocupar">
            <div className="vt-prose">
              <p><b>{AC_DEMO_PUESTO.puesto}</b> en {AC_DEMO_PUESTO.empresa}.</p>
              <p>{AC_DEMO_PUESTO.escenario}</p>
            </div>
            <ul className="vt-acx-equipo" aria-label="Tu equipo">
              {AC_DEMO_PUESTO.equipo.map(([n, rol]) => <li key={n}><b>{n}</b><span>{rol}</span></li>)}
            </ul>
          </Capa>
          <Capa kind="ev" title="Cómo funciona">
            <ol className="vt-acx-pasos">
              <li><span>01</span>Respondes como candidata: cinco mensajes de la charola y dos casos.</li>
              <li><span>02</span>En cada uno decides qué haces y lo explicas con tus palabras.</li>
              <li><span>03</span>Al terminar cambias de silla y ves tu resultado como evaluadora.</li>
            </ol>
            <p className="vt-note">No hay respuestas correctas. Puedes saltarte ejercicios: con {AC_DEMO_MIN} respondidos ya hay resultado. Completo toma de 10 a 12 minutos.</p>
            {voz && k && (
              <AcVoz tipo="guia" k={k} nombre={voz.guia} titulo={`${voz.guia} te lo explica por voz`} texto="Una llamada de dos minutos sobre cómo se hace la práctica. Es opcional y no te dice qué responder." boton="Escuchar la explicación" />
            )}
            <button type="button" className="vt-btn vt-btn--solid" style={{ marginTop: 14 }} onClick={empezar}><Icon name="assessment-center" /> Abrir la charola</button>
            <p className="vt-note">
              {configured && k
                ? "Tus respuestas se envían a la IA solo para proponer puntajes y no se guardan en Aivals."
                : "Tus respuestas no salen de este navegador. La propuesta de puntajes de la IA se activa en sesiones guiadas; aquí calificas tú con la rúbrica."}
            </p>
          </Capa>
        </div>
      )}

      {fase === "run" && (
        <div className="vt-stack">
          <nav className="vt-acx-steps" aria-label="Ejercicios">
            {EJ.map((x, i) => {
              const ok = respondido(x, resp[x.id]);
              return (
                <button key={x.id} type="button" aria-pressed={i === idx} aria-label={`${x.tipo} ${x.titulo}${ok ? ", respondido" : ""}`} className={ok ? "ok" : ""} onClick={() => ir(i)}>
                  {ok ? <Icon name="check" /> : x.tipo === "Caso" ? `C${i - 4}` : i + 1}
                </button>
              );
            })}
            <span className="vt-note" aria-live="polite" style={{ margin: 0 }}>{hechos} de {EJ.length} respondidos</span>
          </nav>

          <Capa kind="ev" title={e.tipo === "Mensaje" ? `Mensaje ${idx + 1} de 5` : `Caso ${idx - 4} de 2`}>
            {e.de && <div className="vt-acx-de">De: {e.de}</div>}
            <h3 className="vt-acx-asunto">{e.titulo}</h3>
            <p className="vt-acx-cuerpo">{e.cuerpo}</p>
            {e.pregunta && <p className="vt-acx-cuerpo" style={{ fontWeight: 600 }}>{e.pregunta}</p>}

            {e.tipo === "Mensaje" && (
              <>
                <div className="vt-acx-q" id={`q1-${e.id}`}>¿Qué haces?</div>
                <div className="vt-seg" role="group" aria-labelledby={`q1-${e.id}`}>
                  {AC_DEMO_ACCIONES.map((a) => <button key={a} type="button" aria-pressed={r.accion === a} onClick={() => set({ accion: a })}>{a}</button>)}
                </div>
                <div className="vt-acx-q" id={`q2-${e.id}`}>¿Cuándo?</div>
                <div className="vt-seg" role="group" aria-labelledby={`q2-${e.id}`}>
                  {AC_DEMO_MOMENTOS.map((m) => <button key={m} type="button" aria-pressed={r.momento === m} onClick={() => set({ momento: m })}>{m}</button>)}
                </div>
              </>
            )}
            <label className="vt-acx-q" htmlFor={`t-${e.id}`}>{e.tipo === "Mensaje" ? "¿Por qué, y qué instrucción das?" : "Tu respuesta"}</label>
            <textarea
              id={`t-${e.id}`} className="vt-input vt-textarea" maxLength={AC_DEMO_MAX_CHARS} value={r.texto}
              placeholder={e.tipo === "Mensaje" ? "Escribe como lo harías en el trabajo: a quién, qué le pides y para cuándo." : "Escribe qué harías y cómo lo dirías."}
              onChange={(ev) => set({ texto: ev.target.value })}
            />
            <div className="vt-acx-nav">
              <button type="button" className="vt-btn" disabled={idx === 0} onClick={() => ir(idx - 1)}><Icon name="back" /> Anterior</button>
              {idx < EJ.length - 1
                ? <button type="button" className="vt-btn vt-btn--solid" onClick={() => ir(idx + 1)}>Siguiente <Icon name="next" /></button>
                : <button type="button" className="vt-btn vt-btn--solid" disabled={hechos < AC_DEMO_MIN} onClick={terminar}>Ver mi resultado <Icon name="next" /></button>}
            </div>
            {idx === EJ.length - 1 && hechos < AC_DEMO_MIN && <p className="vt-note">Responde al menos {AC_DEMO_MIN} ejercicios para ver un resultado.</p>}
            {idx < EJ.length - 1 && hechos >= AC_DEMO_MIN && (
              <p className="vt-note"><button type="button" className="vt-acx-link" onClick={terminar}>Terminar ahora y ver mi resultado con {hechos} respondidos</button></p>
            )}
          </Capa>

          <details className="vt-acx-det">
            <summary>Recordar el puesto y el equipo</summary>
            <p>{AC_DEMO_PUESTO.puesto}, {AC_DEMO_PUESTO.empresa}. {AC_DEMO_PUESTO.escenario}</p>
            <ul className="vt-acx-equipo">{AC_DEMO_PUESTO.equipo.map(([n, rol]) => <li key={n}><b>{n}</b><span>{rol}</span></li>)}</ul>
          </details>
        </div>
      )}

      {fase === "scoring" && (
        <div className="vt-stack">
          <Capa kind="ia" title="Leyendo tus respuestas">
            <p className="vt-prose" aria-live="polite">La IA está clasificando tus respuestas por competencia y buscando la cita que sustenta cada puntaje. Tarda cerca de un minuto.</p>
            <div className="vt-acx-wait" aria-hidden="true"><i /></div>
          </Capa>
        </div>
      )}

      {fase === "done" && <Resultado resp={resp} res={res} minutos={minutos} aviso={aviso} iaPosible={configured && !!k} onReiniciar={reiniciar} voz={voz && k ? { k, nombre: voz.resultados } : null} />}
    </div>
  );
}

function Resultado({ resp, res, minutos, aviso, iaPosible, onReiniciar, voz }: { resp: AcDemoRespuestas; res: AcDemoResultado | null; minutos: number | null; aviso: string | null; iaPosible: boolean; onReiniciar: () => void; voz: { k: string; nombre: string } | null }) {
  const hechos = useMemo(() => EJ.filter((e) => respondido(e, resp[e.id])), [resp]);
  const ids = useMemo(() => new Set(hechos.map((e) => e.id)), [hechos]);
  // Solo las competencias que tuvieron dónde observarse en lo que sí respondió.
  const comps = useMemo(() => AC_DEMO_COMPETENCIAS.filter((c) => OBSERVA[c.key].some((id) => ids.has(id))), [ids]);
  const [sel, setSel] = useState(comps[0]?.key ?? "");
  const [mine, setMine] = useState<Record<string, number>>({});
  const [dictamen, setDictamen] = useState("");

  const mensajes = hechos.filter((e) => e.tipo === "Mensaje");
  const acciones = AC_DEMO_ACCIONES.map((a) => [a, mensajes.filter((e) => resp[e.id]?.accion === a).length] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const antes = mensajes.filter((e) => resp[e.id]?.momento === AC_DEMO_MOMENTOS[0]).length;
  const palabras = hechos.reduce((n, e) => n + resp[e.id].texto.trim().split(/\s+/).length, 0);

  const c = comps.find((x) => x.key === sel) ?? comps[0];
  const ia = (key: string) => (res?.scores ?? []).filter((s) => s.competency === key);
  const sinEv = (key: string) => (res?.sinEvidencia ?? []).filter((s) => s.competency === key);
  const propuestas = c ? ia(c.key) : [];
  const faltan = c ? sinEv(c.key) : [];
  const citas = propuestas.flatMap((s) => s.evidence);
  const donde = c ? hechos.filter((e) => OBSERVA[c.key].includes(e.id)) : [];
  const sueltas = citas.filter((q) => !hechos.some((e) => resp[e.id].texto.includes(q)));
  const puestos = comps.filter((x) => mine[x.key] != null);
  const corregidos = puestos.filter((x) => { const p = ia(x.key); return p.length > 0 && !p.some((s) => s.score === mine[x.key]); }).length;

  return (
    <div className="vt-stack">
      <div>
        <h2 className="vt-h2">Tu resultado, visto como evaluadora</h2>
        <p className="vt-lead">Así llega un Assessment Center a tu escritorio: lo que la persona hizo, lo que la IA propone y el lugar donde decides tú. No hay puntaje global ni recomendación.</p>
        {aviso && <p className="vt-note" role="status">{aviso}</p>}
        {voz && (
          <AcVoz tipo="resultados" k={voz.k} nombre={voz.nombre} titulo={`${voz.nombre} te explica el resultado por voz`} texto="Te dice cómo leer la pantalla y qué propone la IA. No da veredicto: los puntajes y el dictamen son tuyos." boton="Escuchar la lectura" respuestas={resp} resultado={res} />
        )}
      </div>

      <Capa kind="ev" title="Lo que hiciste">
        <dl className="vt-facts" style={{ margin: 0 }}>
          <div><dt>Respondiste</dt><dd>{hechos.length} de {EJ.length} ejercicios{minutos ? `, en ${minutos} min` : ""}</dd></div>
          <div><dt>Tus acciones</dt><dd>{acciones.length ? acciones.map(([a, n]) => `${a} ${n}`).join(" · ") : "Solo casos"}</dd></div>
          <div><dt>Antes de la junta</dt><dd>{antes} de {mensajes.length} mensajes · {palabras} palabras escritas</dd></div>
        </dl>
        <details className="vt-acx-det" style={{ marginTop: 14 }}>
          <summary>Ver tus respuestas completas, palabra por palabra</summary>
          <div style={{ display: "grid", gap: 14, marginTop: 12 }}>
            {hechos.map((e) => (
              <blockquote key={e.id} className="vt-quote">
                {resp[e.id].texto.trim()}
                <cite>{e.tipo}: {e.titulo}.{e.tipo === "Mensaje" ? ` ${resp[e.id].accion}, ${resp[e.id].momento?.toLowerCase()}.` : ""}</cite>
              </blockquote>
            ))}
          </div>
        </details>
      </Capa>

      {res?.resumen && (
        <Capa kind="ia" title="Lectura general">
          <p className="vt-prose">{res.resumen}</p>
        </Capa>
      )}

      {c && (
        <div>
          <h3 className="vt-h2" style={{ fontSize: "1.15rem", marginTop: 12 }}>Competencia por competencia</h3>
          <p className="vt-lead">{res ? "Elige una competencia: verás dónde se observó, qué propone la IA y con qué cita, y podrás confirmar o corregir el puntaje." : "Elige una competencia: verás dónde se observó y la rúbrica para poner tu puntaje."}</p>
          <div className="vt-two" style={{ marginTop: 16 }}>
            <div className="vt-pick" role="group" aria-label="Competencias">
              {comps.map((x) => {
                const p = ia(x.key);
                return (
                  <button key={x.key} type="button" aria-pressed={x.key === c.key} onClick={() => setSel(x.key)}>
                    {x.nombre}
                    <small>{p.length ? `IA propone ${p.map((s) => s.score).join(" y ")}` : sinEv(x.key).length ? "IA: sin evidencia suficiente" : "Sin propuesta de IA"} · {mine[x.key] != null ? `Tú: ${mine[x.key]}` : "Tú: pendiente"}</small>
                  </button>
                );
              })}
            </div>
            <div className="vt-stack" style={{ marginTop: 0 }}>
              <Capa kind="ev" title="Dónde se observó">
                <p className="vt-note" style={{ marginTop: 0 }}>{c.definicion}</p>
                <div style={{ display: "grid", gap: 14, marginTop: 12 }}>
                  {donde.map((e) => (
                    <blockquote key={e.id} className="vt-quote">
                      <Marked text={resp[e.id].texto.trim()} quotes={citas} />
                      <cite>{e.tipo}: {e.titulo}.{e.tipo === "Mensaje" ? ` ${resp[e.id].accion}, ${resp[e.id].momento?.toLowerCase()}.` : ""}</cite>
                    </blockquote>
                  ))}
                </div>
              </Capa>

              {propuestas.map((s, i) => (
                <Capa key={i} kind="ia" title={propuestas.length > 1 ? (s.exercise === "sjt" ? "En los casos" : "En la charola") : undefined}>
                  <div className="vt-score"><Dots value={s.score} /> {s.score} de 5</div>
                  <p className="vt-prose" style={{ marginTop: 8 }}>{s.rationale}</p>
                  <p className="vt-note"><b>Ancla del nivel {s.score}:</b> {c.anclas[s.score]}</p>
                </Capa>
              ))}
              {faltan.map((s, i) => (
                <Capa key={`f${i}`} kind="ia" title="Sin evidencia suficiente">
                  <p className="vt-prose" style={{ marginTop: 0 }}>La IA no propone puntaje: {s.motivo}</p>
                  <p className="vt-note">Un número aquí diría que la persona lo hizo mal, cuando en realidad no se observó. Si importa para el puesto, explóralo en la entrevista.</p>
                </Capa>
              ))}
              {sueltas.length > 0 && (
                <Capa kind="ia" title="Citas que usó la IA">
                  <div style={{ display: "grid", gap: 8 }}>{sueltas.slice(0, 3).map((q) => <blockquote key={q} className="vt-quote" style={{ fontSize: 15 }}>«{q}»</blockquote>)}</div>
                </Capa>
              )}
              {!res && (
                <Capa kind="ia">
                  <p className="vt-prose">{iaPosible ? "Esta vez no hay propuesta de la IA." : "En una sesión guiada, aquí aparece el puntaje que propone la IA con la cita que lo sustenta."} El método no cambia: la propuesta es un insumo y el puntaje lo pones tú.</p>
                </Capa>
              )}

              <Capa kind="tu" title="Tu puntaje">
                <div className="vt-score">
                  <span className="vt-dots vt-dots--tu" role="group" aria-label={`Tu puntaje en ${c.nombre}`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" className={mine[c.key] != null && n <= mine[c.key] ? "f" : ""} aria-label={`${n} de 5`} aria-pressed={mine[c.key] === n} onClick={() => setMine({ ...mine, [c.key]: n })} />
                    ))}
                  </span>
                  {mine[c.key] == null ? (propuestas.length ? "Confirma o corrige" : "Elige un nivel") : `${mine[c.key]} de 5${propuestas.length ? (propuestas.some((s) => s.score === mine[c.key]) ? " · confirmado por ti" : " · corregido por ti") : ""}`}
                </div>
                {mine[c.key] != null && <p className="vt-note"><b>Ancla del nivel {mine[c.key]}:</b> {c.anclas[mine[c.key]]}</p>}
                <details className="vt-acx-det" style={{ marginTop: 12 }}>
                  <summary>Ver la rúbrica completa: {c.indicador.toLowerCase()}</summary>
                  <ol className="vt-acx-anclas">{[5, 4, 3, 2, 1].map((n) => <li key={n}><span>{n}</span>{c.anclas[n]}</li>)}</ol>
                </details>
              </Capa>
            </div>
          </div>
        </div>
      )}

      <Capa kind="tu" title="Tu dictamen">
        <p className="vt-prose" aria-live="polite">
          {puestos.length === 0 ? `Aún no pones puntajes. Hay ${comps.length} competencias observadas.` : `Pusiste ${puestos.length} de ${comps.length} puntajes${res ? `: ${puestos.length - corregidos} coinciden con la propuesta de la IA y ${corregidos} son correcciones tuyas` : ""}.`}
        </p>
        <label className="vt-acx-q" htmlFor="vt-acx-dict">Lo que concluyes tú, con tus palabras</label>
        <textarea id="vt-acx-dict" className="vt-input vt-textarea" value={dictamen} maxLength={1500} onChange={(ev) => setDictamen(ev.target.value)} placeholder="El dictamen lo escribe quien evalúa. La IA no recomienda contratar ni descartar." />
        <div className="vt-acx-nav no-print">
          <button type="button" className="vt-btn" onClick={onReiniciar}>Empezar de nuevo</button>
          <button type="button" className="vt-btn vt-btn--solid" onClick={() => window.print()}><Icon name="print" /> Imprimir o guardar en PDF</button>
        </div>
        <p className="vt-note">Nada de esto se guarda: al cerrar la página desaparece. Las anclas de esta rúbrica son provisionales; en un proyecto real se ajustan al catálogo de competencias de cada cliente.</p>
      </Capa>
    </div>
  );
}
