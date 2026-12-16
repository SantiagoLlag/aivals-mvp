"use client";
// Entrevista por voz de demostración. Primero presenta el puesto; la llamada solo se activa si el
// despliegue la configuró y esta pantalla se abrió con la clave de sesión (?k=...).
import { useEffect, useRef, useState } from "react";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { Capa, Icon } from "./ui";
import { Puntajes, type VozScore } from "./demos";
import EntrevistaResultado from "./EntrevistaResultado";

export interface PuestoVista { slug: string; puesto: string; empresa: string; contexto: string; competencias: { nombre: string; busca: string }[] }
// visual: resultado en cifras y mapa de evidencia (FF_VITRINA_ENTREVISTA_VISUAL); voz: nombre de la guía de voz del resultado, o null.
type Props = { configured: boolean; entrevistadora: string; puestos: PuestoVista[]; visual?: boolean; voz?: string | null; abierta?: boolean };
type Step = "idle" | "call" | "scoring" | "done";
type Result = { transcript: { role: "agent" | "user"; text: string }[]; durationSecs?: number | null; resumen: string; scores: VozScore[]; pendientes: string[]; calificado: boolean };
const LS = "vt_voz_k"; // la misma clave de sesión que la llamada del role-play

export default function EntrevistaLive(props: Props) {
  return (
    <ConversationProvider>
      <Inner {...props} />
    </ConversationProvider>
  );
}

function Inner({ configured, entrevistadora, puestos, visual, voz, abierta = false }: Props) {
  const [k, setK] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<Step>("idle");
  const [sel, setSel] = useState(puestos[0].slug);
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const idRef = useRef<string | null>(null);
  const manual = useRef(false);
  const finishing = useRef(false);
  const selRef = useRef(sel);
  selRef.current = sel;
  const p = puestos.find((x) => x.slug === sel) ?? puestos[0];

  useEffect(() => {
    const url = new URL(window.location.href);
    const q = url.searchParams.get("k");
    if (q) {
      try { window.localStorage.setItem(LS, q); } catch {}
      url.searchParams.delete("k");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    let stored: string | null = q;
    try { stored = stored ?? window.localStorage.getItem(LS); } catch {}
    setK(stored ?? (abierta ? "abierta" : null));
    setReady(true);
  }, []);

  const conversation = useConversation({
    onConnect: () => { try { idRef.current = conversation.getId(); } catch {} },
    onError: (e: unknown) => setError(typeof e === "string" ? e : (e as Error)?.message ?? "Error de conexión."),
    onDisconnect: () => { if (!manual.current) void finish(); },
  });

  async function start() {
    setError(null); setRes(null); manual.current = false; idRef.current = null;
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("El navegador no dio permiso de micrófono. Actívalo en el candado de la barra de direcciones y vuelve a intentar.");
      return;
    }
    try {
      const r = await fetch("/api/vitrina/entrevista/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ k, nombre, puesto: sel }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "No se pudo iniciar la entrevista.");
      conversation.startSession({ signedUrl: j.signedUrl, dynamicVariables: j.dynamicVariables, connectionType: "websocket" } as never);
      setStep("call");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function hangup() {
    manual.current = true;
    try { idRef.current = idRef.current || conversation.getId(); } catch {}
    try { await conversation.endSession(); } catch {}
    void finish();
  }

  async function finish() {
    if (finishing.current) return;
    finishing.current = true;
    const id = idRef.current;
    if (!id) { setError("La llamada se cortó antes de empezar. Intenta de nuevo."); setStep("idle"); finishing.current = false; return; }
    setStep("scoring");
    try {
      const r = await fetch("/api/vitrina/entrevista/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ k, conversationId: id, puesto: selRef.current }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "No se pudo leer la entrevista.");
      setRes(j as Result);
      setStep("done");
    } catch (e) {
      setError((e as Error).message);
      setStep("idle");
    } finally {
      finishing.current = false;
    }
  }

  const live = configured && !!k;
  const speaking = conversation.isSpeaking;
  const connected = conversation.status === "connected";
  const locked = step !== "idle";

  return (
    <div>
      <div className="vt-ent-tabs" role="group" aria-label="Puesto de la entrevista">
        {puestos.map((x) => (
          <button key={x.slug} type="button" aria-pressed={x.slug === sel} disabled={locked && x.slug !== sel} onClick={() => !locked && setSel(x.slug)}>{x.puesto}</button>
        ))}
      </div>

      <section className="vt-ent-brief" aria-live="polite">
        <div className="vt-over">Esta entrevista es para el puesto de</div>
        <h2>{p.puesto}</h2>
        <p className="emp">{p.empresa}</p>
        <p className="ctx">{p.contexto}</p>
        <ul className="vt-ent-comps">
          {p.competencias.map((c) => (
            <li key={c.nombre}><b>{c.nombre}</b><span>{c.busca}</span></li>
          ))}
        </ul>
      </section>

      <div className="vt-stack">
        <section className="vt-capa">
          <header className="vt-over"><Icon name="phone" />Cómo funciona</header>
          <div className="body">
          <div className="vt-prose">
            <p>Tú respondes como candidata al puesto. {entrevistadora} es una entrevistadora virtual: abre diciendo para qué puesto es, pide ejemplos reales de tu experiencia y repregunta hasta tener la situación, lo que hiciste y el resultado. Dura cerca de ocho minutos y puedes colgar cuando quieras.</p>
          </div>

          {step === "idle" && ready && live && (
            <div style={{ display: "grid", gap: 12, marginTop: 16, maxWidth: 420 }}>
              <label htmlFor="vt-ent-nombre" style={{ fontSize: 15 }}>Tu nombre, para que {entrevistadora} te llame por él (opcional)</label>
              <input id="vt-ent-nombre" className="vt-input" value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} autoComplete="given-name" />
              <button type="button" className="vt-btn vt-btn--solid" style={{ justifySelf: "start" }} onClick={start}><Icon name="phone" /> Iniciar la entrevista</button>
              <p className="vt-note" style={{ margin: 0 }}>Se pedirá permiso de micrófono. Conviene usar audífonos. La llamada se transcribe para mostrarte el resultado y no se guarda en Aivals.</p>
            </div>
          )}
          {step === "idle" && ready && !live && (
            <p className="vt-note">La entrevista en vivo se activa en sesiones guiadas, con el enlace que te comparte Aivals.</p>
          )}

          {step === "call" && (
            <div style={{ textAlign: "center", marginTop: 20 }}>
              <div className={`vt-callorb${speaking ? " on" : ""}`}><Icon name="role-play" /></div>
              <p style={{ fontWeight: 600, margin: "14px 0 0" }}>{entrevistadora}, entrevistadora virtual</p>
              <p className="vt-note" style={{ marginTop: 2 }} aria-live="polite">{!connected ? "Conectando…" : speaking ? "Está hablando" : "Te escucha. Tómate tu tiempo para responder."}</p>
              <button type="button" className="vt-btn" style={{ marginTop: 14 }} onClick={hangup}>Terminar y ver el resultado</button>
            </div>
          )}

          {step === "scoring" && <p className="vt-note" aria-live="polite">Transcribiendo la entrevista y leyendo la evidencia. Tarda cerca de un minuto.</p>}
          {error && <p className="vt-err" role="alert" style={{ marginTop: 12 }}>{error}</p>}
          </div>
        </section>

        {step === "done" && res && visual && (
          <EntrevistaResultado res={res} puesto={{ slug: p.slug, puesto: p.puesto, empresa: p.empresa }} entrevistadora={entrevistadora} voz={voz && k ? { k, nombre: voz, candidata: nombre } : null} onReset={() => { setRes(null); setStep("idle"); }} />
        )}
        {step === "done" && res && !visual && (
          <>
            <Capa kind="ev" title="Tu entrevista, transcrita">
              <div style={{ display: "grid", gap: 10 }}>
                {res.transcript.map((t, i) => (
                  <div key={i} className={`vt-turn vt-turn--${t.role === "user" ? "u" : "a"}`}>
                    <small>{t.role === "user" ? "Tú, como candidata" : `${entrevistadora}, entrevistadora virtual`}</small>
                    <span>{t.text}</span>
                  </div>
                ))}
              </div>
            </Capa>
            {res.calificado ? <Puntajes scores={res.scores} resumen={res.resumen} /> : <p className="vt-note">{res.resumen}</p>}
            {res.pendientes.length > 0 && (
              <Capa kind="ia" title="Qué falta explorar">
                <ol className="vt-ent-pend">{res.pendientes.map((q) => <li key={q}>{q}</li>)}</ol>
              </Capa>
            )}
            <Capa kind="tu" title="El dictamen es de la evaluadora">
              <p className="vt-prose">El puntaje mide qué tan sólida es la evidencia que dio la persona, no si es apta para el puesto. La evaluadora lee la transcripción, confirma o corrige cada puntaje y decide qué pregunta en su propia entrevista.</p>
              <button type="button" className="vt-btn" style={{ marginTop: 12 }} onClick={() => { setRes(null); setStep("idle"); }}>Hacer otra entrevista</button>
            </Capa>
          </>
        )}
      </div>
    </div>
  );
}
