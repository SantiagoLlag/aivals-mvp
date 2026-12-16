// Demo en vivo del test HUMAN (FF_VITRINA_HUMAN_DEMO): la visitante contesta DISC + Valores +
// Proceso Pensante y ve su resultado. El navegador solo recibe los reactivos, sin claves.
import { FLAGS } from "@/lib/flags";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import Marco from "@/components/vitrina/Marco";
import HumanLive from "@/components/vitrina/HumanLive";
import { Icon } from "@/components/vitrina/ui";
import { piezaBySlug } from "@/lib/vitrina/catalog";
import { publicTest } from "@/lib/human/publicTest";
import { humanDemoEnabled, humanDemoIaConfigured } from "@/lib/vitrina/human-demo-server";

export const dynamic = "force-dynamic"; // la lectura de la IA depende de variables de entorno
export const metadata: Metadata = { title: "Contesta el HUMAN · Aivals" };

export default function HumanDemoPage() {
  const pieza = piezaBySlug("human");
  if (!humanDemoEnabled() || !pieza) notFound();
  return (
    <Marco pieza={pieza}>
      <header className="vt-hero" style={{ paddingBottom: 4 }}>
        <div className="vt-over">Pieza {pieza.n} · Demo en vivo</div>
        <h1 className="vt-h1">Contesta el HUMAN</h1>
        <p className="vt-prom">Primero respondes como candidata. Al final ves tus resultados y su lectura.</p>
        <p className="vt-note no-print"><Link href="/vitrina/human" style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 40, color: "var(--teal)" }}><span style={{ width: 16, display: "inline-flex" }}><Icon name="back" /></span> Volver a la pieza</Link></p>
      </header>
      <HumanLive test={publicTest} configured={humanDemoIaConfigured()} abierta={FLAGS.vitrinaSinClave} />
    </Marco>
  );
}
