"use client";
// Demo en vivo del test HUMAN (FF_VITRINA_HUMAN_DEMO). La visitante contesta los tres instrumentos
// como candidata y después ve sus resultados en las tres capas de siempre: evidencia (el motor del
// producto, sin IA), interpretación (la propone la IA, solo en sesiones guiadas con ?k=...) y su
// propia lectura. Las claves de calificación nunca llegan al navegador; nada se guarda en Aivals.
import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicTest } from "@/lib/human/publicTest";
import { Bars, Capa, Icon } from "./ui";
import {
  DISC_N, ESTILO_N, LS_HUMAN, PERFIL_N, VALOR_N,
  type HumanDemoAnalisis, type HumanDemoRespuestas, type HumanDemoResultado,
} from "@/lib/vitrina/human-demo";

type Fase = "intro" | "run" | "scoring" | "done";
type Inst = "disc" | "valores" | "penI" | "penII" | "penIII";
type Pagina = { inst: Inst; desde: number; hasta: number };
const LS_K = "vt_voz_k"; // misma clave de sesión guiada que las otras demos en vivo

const DISC_C: Record<string, string> = { D: "#9c4a39", I: "#b08a32", S: "#3a7d5e", C: "#3f6390" };
const PERFILES = [
  { k: "observado", d: "Cómo te comportas en lo cotidiano." },
  { k: "proyectado", d: "Cómo crees que debes mostrarte." },
  { k: "bajoPresion", d: "Cómo respondes cuando la exigencia sube." },
] as const;

const BLOQUES = [
  { k: "disc", n: "Conducta", sub: "DISC" },
  { k: "valores", n: "Motivadores", sub: "Valores" },
  { k: "pensante", n: "Pensamiento", sub: "Proceso Pensante" },
] as const;

function paginas(t: PublicTest): Pagina[] {
  const P: Pagina[] = [];
  const trozos = (inst: Inst, total: number, n: number) => {
    for (let i = 0; i < total; i += n) P.push({ inst, desde: i, hasta: Math.min(total, i + n) });
  };
  trozos("disc", t.disc.series.length, 4);
  trozos("valores", t.valores.series.length, 2);
  trozos("penI", t.pensante.groupI.questions.length, 5);
  trozos("penII", t.pensante.groupII.items.length, 10);
  trozos("penIII", t.pensante.groupIII.items.length, 10);
  return P;
}
const bloqueDe = (i: Inst) => (i === "disc" ? "disc" : i === "valores" ? "valores" : "pensante");

const vacio = (): HumanDemoRespuestas => ({ disc: {}, valores: {}, pensante: {} });

export default function HumanLive({ test, configured, abierta = false }: { test: PublicTest; configured: boolean; abierta?: boolean }) {
  const PAG = useMemo(() => paginas(test), [test]);
  const [k, setK] = useState<string | null>(null);
  const [fase, setFase] = useState<Fase>("intro");
  const [pag, setPag] = useState(0);
  const [resp, setResp] = useState<HumanDemoRespuestas>(vacio);
  const [inicio, setInicio] = useState<number | null>(null);
  const [minutos, setMinutos] = useState<number | null>(null);
  const [res, setRes] = useState<HumanDemoResultado | null>(null);
  const [ia, setIa] = useState<{ estado: "no" | "cargando" | "ok" | "error"; a?: HumanDemoAnalisis }>({ estado: "no" });
  const [error, setError] = useState<string | null>(null);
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
      const s = JSON.parse(window.localStorage.getItem(LS_HUMAN) ?? "null");
      if (s && typeof s === "object") {
        if (s.resp && typeof s.resp === "object") setResp({ ...vacio(), ...s.resp });
        if (typeof s.pag === "number" && s.pag >= 0 && s.pag < PAG.length) setPag(s.pag);
        if (typeof s.inicio === "number") setInicio(s.inicio);
        if (s.fase === "run") setFase("run");
      }
    } catch {}
    hydrated.current = true;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!hydrated.current || fase === "scoring" || fase === "done") return;
    try { window.localStorage.setItem(LS_HUMAN, JSON.stringify({ resp, pag, inicio, fase })); } catch {}
  }, [resp, pag, inicio, fase]);

  const subir = () => top.current?.scrollIntoView({ block: "start" });

  // ---- qué está completo
  const discOk = (n: number) => { const a = resp.disc[n]; return !!(a?.mas && a?.menos && a.mas !== a.menos); };
  const valOk = (n: number, len: number) => (resp.valores[n]?.length ?? 0) === len;
  const penOk = (id: string) => resp.pensante[id] != null;
  const paginaOk = (p: Pagina) => {
    const r = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);
    if (p.inst === "disc") return r(p.desde, p.hasta).every((i) => discOk(test.disc.series[i].n));
    if (p.inst === "valores") return r(p.desde, p.hasta).every((i) => valOk(test.valores.series[i].n, test.valores.series[i].concepts.length));
    if (p.inst === "penI") return r(p.desde, p.hasta).every((i) => test.pensante.groupI.questions[i].options.every((o) => penOk(o.id)));
    const items = p.inst === "penII" ? test.pensante.groupII.items : test.pensante.groupIII.items;
    return r(p.desde, p.hasta).every((i) => penOk(items[i].id));
  };
  const avance = {
    disc: [test.disc.series.filter((s) => discOk(s.n)).length, test.disc.series.length],
    valores: [test.valores.series.filter((s) => valOk(s.n, s.concepts.length)).length, test.valores.series.length],
    pensante: [
      test.pensante.groupI.questions.flatMap((q) => q.options).filter((o) => penOk(o.id)).length +
        [...test.pensante.groupII.items, ...test.pensante.groupIII.items].filter((it) => penOk(it.id)).length,
      test.pensante.groupI.questions.flatMap((q) => q.options).length + test.pensante.groupII.items.length + test.pensante.groupIII.items.length,
    ],
  } as const;
  const todo = PAG.every(paginaOk);

  function empezar() {
    if (!inicio) setInicio(Date.now());
    setFase("run");
    subir();
  }
  const ir = (i: number) => { setPag(i); subir(); };

  async function terminar() {
    setError(null);
    setFase("scoring");
    subir();
    try {
      const rq = await fetch("/api/vitrina/human/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ respuestas: resp }) });
      const j = await rq.json().catch(() => ({}));
      if (!rq.ok) throw new Error(j.error || "No se pudo calcular el resultado.");
      setRes(j as HumanDemoResultado);
      setMinutos(inicio ? Math.max(1, Math.round((Date.now() - inicio) / 60000)) : null);
      setFase("done");
      try { window.localStorage.removeItem(LS_HUMAN); } catch {}
      if (configured && k) pedirIa();
    } catch (e: any) {
      setError(`${e?.message || "No se pudo calcular el resultado."} Tus respuestas siguen aquí: intenta de nuevo.`);
      setFase("run");
    }
  }

  async function pedirIa() {
    setIa({ estado: "cargando" });
    try {
      const rq = await fetch("/api/vitrina/human/analisis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ k, respuestas: resp }) });
      if (!rq.ok) throw new Error();
      setIa({ estado: "ok", a: (await rq.json()) as HumanDemoAnalisis });
    } catch {
      setIa({ estado: "error" });
    }
  }

  function reiniciar() {
    try { window.localStorage.removeItem(LS_HUMAN); } catch {}
    setResp(vacio()); setPag(0); setInicio(null); setMinutos(null); setRes(null); setIa({ estado: "no" }); setError(null); setFase("intro");
    subir();
  }

  const p = PAG[pag];
  const bloque = bloqueDe(p.inst);

  return (
    <div ref={top} className="vt-acx">
      {fase === "intro" && (
        <div className="vt-stack">
          <Capa kind="ev" title="Lo que vas a contestar">
            <ol className="vt-hx-tres">
              <li><b>Conducta</b><span>24 grupos de cuatro palabras. Eliges la que más y la que menos te describe.</span></li>
              <li><b>Motivadores</b><span>10 grupos de seis conceptos. Los ordenas por importancia para ti.</span></li>
              <li><b>Pensamiento</b><span>60 reactivos sobre intereses y preferencias. Calificas cada uno.</span></li>
            </ol>
            <p className="vt-note">No es una prueba de inteligencia y no hay respuestas buenas o malas. Contesta rápido y con honestidad: toma de 15 a 25 minutos. Si cierras la pestaña, tu avance se queda en este navegador.</p>
            <button type="button" className="vt-btn vt-btn--solid" style={{ marginTop: 14 }} onClick={empezar}><Icon name="human" /> Empezar el test</button>
            <p className="vt-note">
              Tus respuestas se calculan con el motor del producto y no se guardan en Aivals.
              {configured && k ? " Al final, la IA propone una lectura integrada de tus resultados." : " La lectura integrada de la IA se activa en sesiones guiadas; aquí verás la evidencia y los textos del manual."}
            </p>
          </Capa>
        </div>
      )}

      {fase === "run" && (
        <div className="vt-stack">
          <nav className="vt-hx-prog" aria-label="Avance">
            {BLOQUES.map((b) => {
              const [h, t] = avance[b.k];
              return (
                <div key={b.k} className={b.k === bloque ? "on" : ""}>
                  <span className="vt-over">{b.n}</span>
                  <span className="trk"><i style={{ width: `${(h / t) * 100}%` }} /></span>
                  <span className="num">{h} de {t}</span>
                </div>
              );
            })}
          </nav>

          <Paso test={test} p={p} resp={resp} setResp={setResp} />

          {error && <p className="vt-err" role="alert">{error}</p>}
          <div className="vt-acx-nav">
            <button type="button" className="vt-btn" disabled={pag === 0} onClick={() => ir(pag - 1)}><Icon name="back" /> Anterior</button>
            {pag < PAG.length - 1
              ? <button type="button" className="vt-btn vt-btn--solid" disabled={!paginaOk(p)} onClick={() => ir(pag + 1)}>Siguiente <Icon name="next" /></button>
              : <button type="button" className="vt-btn vt-btn--solid" disabled={!todo} onClick={terminar}>Ver mis resultados <Icon name="next" /></button>}
          </div>
          {!paginaOk(p) && <p className="vt-note" style={{ textAlign: "right", marginTop: 0 }}>Completa esta página para continuar.</p>}
          {pag === PAG.length - 1 && paginaOk(p) && !todo && <p className="vt-note" style={{ textAlign: "right", marginTop: 0 }}>Hay páginas anteriores sin completar. Regresa con Anterior.</p>}
        </div>
      )}

      {fase === "scoring" && (
        <div className="vt-stack">
          <Capa kind="ev" title="Calculando">
            <p className="vt-prose" aria-live="polite">El motor aplica las claves y los baremos del instrumento a tus 144 respuestas.</p>
            <div className="vt-acx-wait" aria-hidden="true"><i /></div>
          </Capa>
        </div>
      )}

      {fase === "done" && res && <Resultado res={res} ia={ia} iaPosible={configured && !!k} minutos={minutos} onReintentarIa={pedirIa} onReiniciar={reiniciar} />}
    </div>
  );
}

// ------------------------------------------------------------------ una página del test
function Paso({ test, p, resp, setResp }: { test: PublicTest; p: Pagina; resp: HumanDemoRespuestas; setResp: (f: (r: HumanDemoRespuestas) => HumanDemoRespuestas) => void }) {
  const idx = Array.from({ length: p.hasta - p.desde }, (_, i) => p.desde + i);
  const setPen = (id: string, v: number) => setResp((r) => ({ ...r, pensante: { ...r.pensante, [id]: v } }));

  if (p.inst === "disc") {
    const pick = (n: number, kind: "mas" | "menos", pos: number) =>
      setResp((r) => {
        const cur = { ...(r.disc[n] ?? {}) };
        cur[kind] = pos;
        const otro = kind === "mas" ? "menos" : "mas";
        if (cur[otro] === pos) cur[otro] = undefined;
        return { ...r, disc: { ...r.disc, [n]: cur } };
      });
    return (
      <>
        <Instr t="Conducta" d="En cada grupo elige la palabra que MÁS te describe y la que MENOS te describe. Tienen que ser distintas." />
        {idx.map((i) => {
          const s = test.disc.series[i];
          const a = resp.disc[s.n] ?? {};
          return (
            <section key={s.n} className="vt-hx-card" aria-label={`Grupo ${s.n} de ${test.disc.series.length}`}>
              <div className="vt-over vt-hx-n">Grupo {s.n} de {test.disc.series.length}</div>
              <div className="vt-hx-disc">
                <span />
                <span className="vt-over">Más</span>
                <span className="vt-over">Menos</span>
                {s.words.map((w) => (
                  <Fila key={w.pos} texto={w.text} mas={a.mas === w.pos} menos={a.menos === w.pos} onMas={() => pick(s.n, "mas", w.pos)} onMenos={() => pick(s.n, "menos", w.pos)} />
                ))}
              </div>
            </section>
          );
        })}
      </>
    );
  }

  if (p.inst === "valores") {
    return (
      <>
        <Instr t="Motivadores" d="Toca los conceptos en orden de importancia para ti: el primero que tocas vale 6 y el último 1. Tócalo otra vez para quitarlo." />
        {idx.map((i) => {
          const s = test.valores.series[i];
          const orden = resp.valores[s.n] ?? [];
          const toggle = (id: string) =>
            setResp((r) => {
              const cur = r.valores[s.n] ?? [];
              const nx = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
              return { ...r, valores: { ...r.valores, [s.n]: nx } };
            });
          return (
            <section key={s.n} className="vt-hx-card" aria-label={`Grupo ${s.n} de ${test.valores.series.length}`}>
              <div className="vt-over vt-hx-n">Grupo {s.n} de {test.valores.series.length}</div>
              <div className="vt-hx-rank">
                {s.concepts.map((c) => {
                  const pos = orden.indexOf(c.id);
                  const v = pos === -1 ? null : s.concepts.length - pos;
                  return (
                    <button key={c.id} type="button" aria-pressed={v != null} onClick={() => toggle(c.id)}>
                      <span className="b">{v ?? ""}</span>{c.text.toLowerCase()}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </>
    );
  }

  if (p.inst === "penI") {
    const scale = test.pensante.groupI.scale;
    return (
      <>
        <Instr t={`Pensamiento · ${test.pensante.groupI.title}`} d="Califica cada opción según cuánto te gusta: 5 es lo que más y 1 lo que menos. Puedes repetir calificaciones." />
        {idx.map((i) => {
          const q = test.pensante.groupI.questions[i];
          return (
            <section key={i} className="vt-hx-card">
              <div className="vt-over vt-hx-n">{q.title.replace(/:$/, "").toLowerCase()}</div>
              <div className="vt-hx-items">
                {q.options.map((o) => <Escala key={o.id} texto={o.text} valores={scale} v={resp.pensante[o.id]} onPick={(v) => setPen(o.id, v)} />)}
              </div>
            </section>
          );
        })}
      </>
    );
  }

  const g = p.inst === "penII" ? test.pensante.groupII : test.pensante.groupIII;
  return (
    <>
      <Instr t={`Pensamiento · ${g.title}`} d="Califica cada frase del 1 (no me describe) al 5 (me describe muy bien). Puedes repetir calificaciones." />
      <section className="vt-hx-card">
        <div className="vt-over vt-hx-n">Reactivos {p.desde + 1} a {p.hasta} de {g.items.length}</div>
        <div className="vt-hx-items">
          {idx.map((i) => { const it = g.items[i]; return <Escala key={it.id} texto={it.text} valores={[1, 2, 3, 4, 5]} v={resp.pensante[it.id]} onPick={(v) => setPen(it.id, v)} />; })}
        </div>
      </section>
    </>
  );
}

function Instr({ t, d }: { t: string; d: string }) {
  return (
    <div>
      <h2 className="vt-h2">{t}</h2>
      <p className="vt-lead">{d}</p>
    </div>
  );
}

function Fila({ texto, mas, menos, onMas, onMenos }: { texto: string; mas: boolean; menos: boolean; onMas: () => void; onMenos: () => void }) {
  return (
    <>
      <span className="w">{texto.toLowerCase().replace(/\bdios\b/, "Dios")}</span>
      <button type="button" className="mas" aria-pressed={mas} aria-label={`${texto}: me describe más`} onClick={onMas}>{mas && <Icon name="check" />}</button>
      <button type="button" className="menos" aria-pressed={menos} aria-label={`${texto}: me describe menos`} onClick={onMenos}>{menos && <Icon name="check" />}</button>
    </>
  );
}

function Escala({ texto, valores, v, onPick }: { texto: string; valores: number[]; v?: number; onPick: (v: number) => void }) {
  const t = texto.charAt(0) + texto.slice(1).toLowerCase();
  return (
    <div className="vt-hx-item">
      <span>{t}</span>
      <div className="vt-hx-esc" role="group" aria-label={t}>
        {valores.map((x) => <button key={x} type="button" aria-pressed={v === x} onClick={() => onPick(x)}>{x}</button>)}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ resultado
function Resultado({ res, ia, iaPosible, minutos, onReintentarIa, onReiniciar }: {
  res: HumanDemoResultado;
  ia: { estado: "no" | "cargando" | "ok" | "error"; a?: HumanDemoAnalisis };
  iaPosible: boolean;
  minutos: number | null;
  onReintentarIa: () => void;
  onReiniciar: () => void;
}) {
  const [tab, setTab] = useState<"disc" | "valores" | "pensante">("disc");
  const [perfil, setPerfil] = useState<"observado" | "proyectado" | "bajoPresion">(res.disc.interpretado);
  const [combo, setCombo] = useState(0);
  const valOrden = Object.keys(res.valores.scores).sort((a, b) => res.valores.scores[b] - res.valores.scores[a]);
  const [valor, setValor] = useState(valOrden[0]);
  const estOrden = Object.keys(res.pensante.scores).sort((a, b) => res.pensante.scores[b] - res.pensante.scores[a]);
  const [estilo, setEstilo] = useState(estOrden[0]);
  const [lectura, setLectura] = useState("");

  const prof = res.disc.perfiles[res.disc.interpretado];
  const discTop = (["D", "I", "S", "C"] as const).slice().sort((a, b) => prof[b] - prof[a]);
  const pred = res.valores.predominantes.map((v) => VALOR_N[v]);
  const pf = PERFILES.find((x) => x.k === perfil)!;
  const cb = res.disc.combinaciones[combo];

  return (
    <div className="vt-stack">
      <div>
        <h2 className="vt-h2">Tus resultados</h2>
        <p className="vt-lead">Así llega un HUMAN al escritorio de la evaluadora: lo que calcula el motor, la lectura que propone la IA y el espacio donde decide ella. No hay puntaje global ni recomendación.</p>
      </div>

      <dl className="vt-facts" style={{ margin: 0 }}>
        <div><dt>Conducta</dt><dd>{res.disc.noInterpretable ? "No interpretable" : `${DISC_N[discTop[0]]} ${Math.round(prof[discTop[0]])} y ${DISC_N[discTop[1]]} ${Math.round(prof[discTop[1]])}`}</dd></div>
        <div><dt>Te mueve</dt><dd>{pred.length ? pred.join(", ") : "Ningún valor arriba del corte"}</dd></div>
        <div><dt>Piensas desde</dt><dd>{ESTILO_N[estOrden[0]]} {Math.round(res.pensante.scores[estOrden[0]])} · {res.pensante.ejes.ce.toLowerCase()}</dd></div>
      </dl>
      {minutos && <p className="vt-note" style={{ marginTop: 0 }}>Contestaste 144 reactivos en {minutos} min.</p>}

      <Capa kind="ev" title="Lo que calculó el motor">
        <div className="vt-seg" role="group" aria-label="Instrumento" style={{ marginBottom: 18, display: "flex", width: "fit-content" }}>
          {([["disc", "Conducta (DISC)"], ["valores", "Motivadores"], ["pensante", "Pensamiento"]] as const).map(([k, n]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{n}</button>
          ))}
        </div>

        {tab === "disc" && (
          <>
            {res.disc.noInterpretable && <p className="vt-hx-alerta" role="status"><b>Perfil no interpretable.</b> {res.disc.noInterpretable} En una evaluación real, la evaluadora no lo lee y decide si se repite.</p>}
            <div style={{ marginBottom: 18 }}>
              <div className="vt-seg" role="group" aria-label="Perfil">
                {PERFILES.map((x) => (
                  <button key={x.k} type="button" aria-pressed={perfil === x.k} onClick={() => setPerfil(x.k)}>
                    {PERFIL_N[x.k]}{x.k === res.disc.interpretado ? " · se interpreta" : ""}
                  </button>
                ))}
              </div>
            </div>
            <Bars items={(["D", "I", "S", "C"] as const).map((f) => ({ key: f, label: DISC_N[f], value: res.disc.perfiles[perfil][f], color: DISC_C[f], marker: 50 }))} />
            <div className="vt-leg"><span>{pf.d}</span><span><i />Media de la escala (50)</span></div>
            <p className="vt-note">El HUMAN da tres gráficas. Se interpreta la de bajo presión, salvo que sus cuatro factores caigan entre 40 y 60; entonces se lee la motivada. Lo decide la regla, no la IA.</p>

            {res.disc.combinaciones.length > 0 && (
              <div className="vt-two" style={{ marginTop: 18 }}>
                <div className="vt-pick" role="group" aria-label="Combinaciones de factores">
                  {res.disc.combinaciones.map((c, i) => (
                    <button key={c.par} type="button" aria-pressed={i === combo} onClick={() => setCombo(i)}>
                      <small>Combinación {c.nivel.toLowerCase()}</small>
                      {DISC_N[c.par[0]]} sobre {DISC_N[c.par[2]]}
                    </button>
                  ))}
                </div>
                {cb && (
                  <div className="vt-hx-manual">
                    <div className="vt-over">Texto del manual · {cb.par} {cb.nivel.toLowerCase()}</div>
                    <p>{cb.texto}</p>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {tab === "valores" && (
          <>
            <Bars
              items={valOrden.map((v) => ({ key: v, label: VALOR_N[v], value: res.valores.scores[v], color: res.valores.niveles[v] === "ALTO" ? "var(--teal)" : "#a9adb0", marker: res.valores.corte }))}
              selected={valor} onSelect={setValor}
            />
            <div className="vt-leg"><span><i />Línea de corte del instrumento ({res.valores.corte}). Arriba de ella el valor es predominante. Toca un valor para leerlo.</span></div>
            <div className="vt-hx-manual" style={{ marginTop: 16 }}>
              <div className="vt-over">Texto del manual · {VALOR_N[valor]} {res.valores.niveles[valor].toLowerCase()}</div>
              <p>{res.valores.textos[valor]}</p>
            </div>
          </>
        )}

        {tab === "pensante" && (
          <div className="vt-two">
            <div>
              <Mapa scores={res.pensante.scores} sel={estilo} onSel={setEstilo} />
              <div className="vt-hx-cuad" role="group" aria-label="Estilos de pensamiento">
                {["A", "V", "L", "I"].map((s) => (
                  <button key={s} type="button" aria-pressed={estilo === s} onClick={() => setEstilo(s)}>
                    <small>{res.pensante.niveles[s].toLowerCase()}</small>{ESTILO_N[s]} <b>{Math.round(res.pensante.scores[s])}</b>
                  </button>
                ))}
              </div>
            </div>
            <div className="vt-stack" style={{ marginTop: 0 }}>
              <div className="vt-hx-manual">
                <div className="vt-over">Texto del manual · {ESTILO_N[estilo]} {res.pensante.niveles[estilo].toLowerCase()}</div>
                <p>{res.pensante.textos[estilo]}</p>
              </div>
              <div className="vt-hx-manual">
                <div className="vt-over">Ejes · {res.pensante.ejes.ce.toLowerCase()} · {res.pensante.ejes.id.toLowerCase()}</div>
                <p>{res.pensante.ejesTexto.ce}</p>
                {res.pensante.ejesTexto.cerebroTotal && <p>{res.pensante.ejesTexto.cerebroTotal}</p>}
              </div>
              <p className="vt-note" style={{ marginTop: 0 }}>Cortes del instrumento: bajo hasta 44, medio de 45 a 69, alto desde 70.</p>
            </div>
          </div>
        )}
      </Capa>

      <Capa kind="ia" title="Lectura integrada">
        {!iaPosible && (
          <p className="vt-prose">En una sesión guiada, aquí la IA cruza los tres instrumentos: cómo se combinan, qué no cuadra y qué preguntar en la entrevista. Cada frase cita el dato del motor en que se apoya. En esta sesión ves la evidencia y los textos del manual.</p>
        )}
        {iaPosible && ia.estado === "cargando" && (
          <>
            <p className="vt-prose" aria-live="polite">La IA está cruzando tus tres instrumentos. Tarda unos 20 segundos.</p>
            <div className="vt-acx-wait" aria-hidden="true"><i /></div>
          </>
        )}
        {iaPosible && ia.estado === "error" && (
          <p className="vt-prose">La IA no pudo proponer una lectura esta vez. Tus resultados de arriba están completos. <button type="button" className="vt-acx-link" onClick={onReintentarIa}>Intentar de nuevo</button></p>
        )}
        {iaPosible && ia.estado === "ok" && ia.a && <Lectura a={ia.a} />}
      </Capa>

      <Capa kind="tu" title="Tu lectura">
        <p className="vt-prose">La IA propone; tú decides qué pesa. Anota lo que te hace sentido y lo que no. Esto no se guarda.</p>
        <textarea className="vt-input vt-textarea" style={{ marginTop: 12 }} value={lectura} onChange={(e) => setLectura(e.target.value)} placeholder="Por ejemplo: me reconozco en la conducta bajo presión; los motivadores no me cuadran del todo porque…" />
        <p className="vt-note">Es autoinforme: describe cómo te ves, no cómo te desempeñas. Por eso el HUMAN se contrasta con la entrevista y el Assessment Center.</p>
        <button type="button" className="vt-btn" style={{ marginTop: 6 }} onClick={onReiniciar}>Volver a contestar</button>
      </Capa>
    </div>
  );
}

function Lectura({ a }: { a: HumanDemoAnalisis }) {
  return (
    <div className="vt-hx-ia">
      <p className="vt-prose vt-hx-sint">{a.sintesis}</p>
      {a.conexiones.length > 0 && (
        <>
          <div className="vt-over">Cómo se combinan</div>
          <ul className="vt-hx-con">
            {a.conexiones.map((c, i) => (
              <li key={i}>
                <b>{c.titulo}</b>
                <p>{c.texto}</p>
                <div className="datos">{c.datos.map((d) => <span key={d} className="vt-tag"><Icon name="calc" />{d}</span>)}</div>
              </li>
            ))}
          </ul>
        </>
      )}
      {a.tensiones.length > 0 && (
        <>
          <div className="vt-over">Para explorar</div>
          <ul className="vt-hx-con">
            {a.tensiones.map((c, i) => (
              <li key={i}>
                <p>{c.texto}</p>
                <div className="datos">{c.datos.map((d) => <span key={d} className="vt-tag"><Icon name="calc" />{d}</span>)}</div>
              </li>
            ))}
          </ul>
        </>
      )}
      {a.preguntas.length > 0 && (
        <>
          <div className="vt-over">Preguntas para la entrevista</div>
          <ol className="vt-hx-preg">{a.preguntas.map((q, i) => <li key={i}><span>0{i + 1}</span>{q}</li>)}</ol>
        </>
      )}
      <p className="vt-note">Cada frase cita los datos del motor en que se apoya. Sin veredicto: no dice si eres apta para nada.</p>
    </div>
  );
}

// Mapa de los cuatro estilos: arriba lo conceptual, abajo lo específico; a la izquierda lo
// racional, a la derecha lo intuitivo. El área marca cuánto pesa cada estilo (0 a 100).
const POS: Record<string, [number, number]> = { A: [-1, -1], V: [1, -1], I: [1, 1], L: [-1, 1] };
function Mapa({ scores, sel, onSel }: { scores: Record<string, number>; sel: string; onSel: (s: string) => void }) {
  const C = 160;
  const R = 132;
  const pt = (s: string) => {
    const d = (Math.max(0, Math.min(100, scores[s])) / 100) * R;
    const [x, y] = POS[s];
    return [C + (x * d) / Math.SQRT2, C + (y * d) / Math.SQRT2];
  };
  const poly = ["A", "V", "I", "L"].map((s) => pt(s).join(",")).join(" ");
  return (
    <svg viewBox="0 0 320 320" className="vt-hx-mapa" role="img" aria-label={`Mapa de estilos: ${["A", "V", "I", "L"].map((s) => `${ESTILO_N[s]} ${Math.round(scores[s])}`).join(", ")}`}>
      {["A", "V", "I", "L"].map((s) => {
        const [x, y] = POS[s];
        return <rect key={s} x={x < 0 ? 0 : C} y={y < 0 ? 0 : C} width={C} height={C} className={s === sel ? "q on" : "q"} onClick={() => onSel(s)} />;
      })}
      <circle cx={C} cy={C} r={R * 0.45} className="ring" />
      <circle cx={C} cy={C} r={R * 0.7} className="ring" />
      <circle cx={C} cy={C} r={R} className="ring" />
      <line x1={C} y1={22} x2={C} y2={298} className="ax" />
      <line x1={22} y1={C} x2={298} y2={C} className="ax" />
      <text x={C + R * 0.45 + 3} y={C - 4} className="cut">45</text>
      <text x={C + R * 0.7 + 3} y={C - 4} className="cut">70</text>
      <polygon points={poly} className="area" />
      {["A", "V", "I", "L"].map((s) => { const [x, y] = pt(s); return <circle key={s} cx={x} cy={y} r={s === sel ? 6 : 4.5} className="pt" />; })}
      <text x={12} y={40} className="lbl">Análisis</text>
      <text x={308} y={40} className="lbl" textAnchor="end">Visión</text>
      <text x={12} y={292} className="lbl">Lógica</text>
      <text x={308} y={292} className="lbl" textAnchor="end">Intuición</text>
      <text x={C} y={14} className="eje" textAnchor="middle">conceptual</text>
      <text x={C} y={314} className="eje" textAnchor="middle">específico</text>
    </svg>
  );
}
