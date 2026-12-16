"use client";
// Llamada de práctica en vivo. Solo aparece activa si el despliegue la configuró y esta
// pantalla se abrió con la clave de sesión (?k=...), que se guarda en este navegador.
import { useEffect, useRef, useState } from "react";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { Capa, Icon } from "./ui";
import { Puntajes, type VozScore } from "./demos";

type Props = { configured: boolean; contexto: string; instrucciones: string; colaborador: string; abierta?: boolean };
type Step = "idle" | "call" | "scoring" | "done";
type Result = { transcript: { role: "agent" | "user"; text: string }[]; resumen: string; scores: VozScore[]; calificado: boolean };
const LS = "vt_voz_k";

export default function VozLive(props: Props) {
  return (
    <ConversationProvider>
      <Inner {...props} />
    </ConversationProvider>
  );
}

function Inner({ configured, contexto, instrucciones, colaborador, abierta = false }: Props) {
  const [k, setK] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<Step>("idle");
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const idRef = useRef<string | null>(null);
  const manual = useRef(false);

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
      const r = await fetch("/api/vitrina/voz/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ k, nombre }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "No se pudo iniciar la llamada.");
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

  const finishing = useRef(false);
  async function finish() {
    if (finishing.current) return;
    finishing.current = true;
    const id = idRef.current;
    if (!id) { setError("La llamada se cortó antes de empezar. Intenta de nuevo."); setStep("idle"); finishing.current = false; return; }
    setStep("scoring");
    try {
      const r = await fetch("/api/vitrina/voz/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ k, conversationId: id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "No se pudo calificar la conversación.");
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

  return (
    <div className="vt-stack">
      <Capa kind="ev" title="Tu caso">
        <div className="vt-prose">
          <p>{contexto}</p>
          <p><b>Tu objetivo:</b> {instrucciones}</p>
        </div>

        {step === "idle" && ready && live && (
          <div style={{ display: "grid", gap: 12, marginTop: 16, maxWidth: 420 }}>
            <label htmlFor="vt-nombre" style={{ fontSize: 15 }}>Tu nombre, para que {colaborador} te llame por él (opcional)</label>
            <input id="vt-nombre" className="vt-input" value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} autoComplete="given-name" />
            <button type="button" className="vt-btn vt-btn--solid" style={{ justifySelf: "start" }} onClick={start}><Icon name="phone" /> Iniciar la llamada</button>
            <p className="vt-note" style={{ margin: 0 }}>Se pedirá permiso de micrófono. La llamada se transcribe para darte retroalimentación y no se guarda en Aivals.</p>
          </div>
        )}
        {step === "idle" && ready && !live && (
          <p className="vt-note">La llamada en vivo se activa en sesiones guiadas. Abajo puedes recorrer una conversación de muestra completa.</p>
        )}

        {step === "call" && (
          <div style={{ textAlign: "center", marginTop: 20 }}>
            <div className={`vt-callorb${speaking ? " on" : ""}`}><Icon name="role-play" /></div>
            <p style={{ fontWeight: 600, margin: "14px 0 0" }}>{colaborador}</p>
            <p className="vt-note" style={{ marginTop: 2 }} aria-live="polite">{!connected ? "Conectando…" : speaking ? "Está hablando" : "Te escucha. Habla con naturalidad."}</p>
            <button type="button" className="vt-btn" style={{ marginTop: 14 }} onClick={hangup}>Colgar y ver la retroalimentación</button>
          </div>
        )}

        {step === "scoring" && <p className="vt-note" aria-live="polite">Transcribiendo y calificando la conversación. Tarda cerca de un minuto.</p>}
        {error && <p className="vt-err" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      </Capa>

      {step === "done" && res && (
        <>
          <Capa kind="ev" title="Tu conversación, transcrita">
            <div style={{ display: "grid", gap: 10 }}>
              {res.transcript.map((t, i) => (
                <div key={i} className={`vt-turn vt-turn--${t.role === "user" ? "u" : "a"}`}>
                  <small>{t.role === "user" ? "Tú" : `${colaborador}, simulado`}</small>
                  <span>{t.text}</span>
                </div>
              ))}
            </div>
          </Capa>
          {res.calificado ? <Puntajes scores={res.scores} resumen={res.resumen} /> : <p className="vt-note">{res.resumen}</p>}
          <Capa kind="tu" title="La retroalimentación la da una persona">
            <p className="vt-prose">Estos puntajes son una propuesta para abrir la conversación con tu coach. Quien evalúa los confirma o los corrige.</p>
            <button type="button" className="vt-btn" style={{ marginTop: 12 }} onClick={() => { setRes(null); setStep("idle"); }}>Practicar otra vez</button>
          </Capa>
        </>
      )}
    </div>
  );
}
