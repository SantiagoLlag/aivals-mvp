"use client";
// Guía de voz del demo del Assessment Center (FF_VITRINA_AC_VOZ): una llamada corta y opcional.
// "guia" explica cómo hacer la práctica; "resultados" explica la pantalla de resultados con lo
// que ya se ve en ella. Ninguna califica ni da veredicto.
import { useState } from "react";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { Icon } from "./ui";
import type { AcDemoRespuestas, AcDemoResultado } from "@/lib/vitrina/ac-demo";

type Props = { tipo: "guia" | "resultados"; k: string; nombre: string; titulo: string; texto: string; boton: string; respuestas?: AcDemoRespuestas; resultado?: AcDemoResultado | null; endpoint?: string; payload?: Record<string, unknown> };

export default function AcVoz(props: Props) {
  return (
    <ConversationProvider>
      <Inner {...props} />
    </ConversationProvider>
  );
}

function Inner({ tipo, k, nombre, titulo, texto, boton, respuestas, resultado, endpoint, payload }: Props) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const conversation = useConversation({
    onError: (e: unknown) => { setError(typeof e === "string" ? e : (e as Error)?.message ?? "Error de conexión."); setOn(false); },
    onDisconnect: () => setOn(false),
  });

  async function start() {
    setError(null); setBusy(true);
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("El navegador no dio permiso de micrófono. Actívalo en el candado de la barra de direcciones y vuelve a intentar.");
      setBusy(false);
      return;
    }
    try {
      const r = await fetch(endpoint ?? "/api/vitrina/ac/voz/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload ? { k, ...payload } : { k, tipo, respuestas, resultado }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "No se pudo iniciar la guía de voz.");
      conversation.startSession({ signedUrl: j.signedUrl, dynamicVariables: j.dynamicVariables, connectionType: "websocket" } as never);
      setOn(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function hangup() {
    try { await conversation.endSession(); } catch {}
    setOn(false);
  }

  const speaking = conversation.isSpeaking;
  const connected = conversation.status === "connected";

  return (
    <aside className={`vt-acvoz no-print${on ? " on" : ""}`} aria-label={titulo}>
      <div className={`vt-acvoz__orb${on && speaking ? " on" : ""}`} aria-hidden="true"><Icon name="role-play" /></div>
      <div className="vt-acvoz__tx">
        <b>{titulo}</b>
        <span aria-live="polite">
          {!on ? texto : !connected ? "Conectando…" : speaking ? `${nombre} está hablando. Puedes interrumpirla.` : `${nombre} te escucha.`}
        </span>
        {error && <span className="vt-err" role="alert">{error}</span>}
      </div>
      {on
        ? <button type="button" className="vt-btn" onClick={hangup}>Colgar</button>
        : <button type="button" className="vt-btn" disabled={busy} onClick={start}><Icon name="phone" /> {boton}</button>}
    </aside>
  );
}
