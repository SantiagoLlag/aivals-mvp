// Demo en vivo del Assessment Center (FF_VITRINA_AC_DEMO): la visitante resuelve una charola
// sintética y ve su resultado. No lee ni guarda datos de candidatos.
import { FLAGS } from "@/lib/flags";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import Marco from "@/components/vitrina/Marco";
import AcLive from "@/components/vitrina/AcLive";
import { Icon } from "@/components/vitrina/ui";
import { piezaBySlug } from "@/lib/vitrina/catalog";
import { acDemoEnabled, acDemoIaConfigured } from "@/lib/vitrina/ac-demo-server";
import { AC_VOZ_NOMBRES, acVozConfigured } from "@/lib/vitrina/ac-voz";

export const dynamic = "force-dynamic"; // la propuesta de la IA depende de variables de entorno
export const metadata: Metadata = { title: "Resuelve una charola · Assessment Center · Aivals" };

export default function AcDemoPage() {
  const pieza = piezaBySlug("assessment-center");
  if (!acDemoEnabled() || !pieza) notFound();
  return (
    <Marco pieza={pieza}>
      <header className="vt-hero" style={{ paddingBottom: 4 }}>
        <div className="vt-over">Pieza {pieza.n} · Demo en vivo</div>
        <h1 className="vt-h1">Resuelve una charola</h1>
        <p className="vt-prom">Primero respondes como candidata. Después ves lo que recibirías como evaluadora.</p>
        <p className="vt-note no-print"><Link href="/vitrina/assessment-center" style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 40, color: "var(--teal)" }}><span style={{ width: 16, display: "inline-flex" }}><Icon name="back" /></span> Volver a la pieza</Link></p>
      </header>
      <AcLive abierta={FLAGS.vitrinaSinClave} configured={acDemoIaConfigured()} voz={acVozConfigured() ? AC_VOZ_NOMBRES : null} />
    </Marco>
  );
}
