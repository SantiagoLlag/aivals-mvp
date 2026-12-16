import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Marco, { Hero, Quien } from "@/components/vitrina/Marco";
import { AcDemo, BigFiveDemo, CvDemo, HumanDemo, Transcripcion } from "@/components/vitrina/demos";
import VozLive from "@/components/vitrina/VozLive";
import VideoPieza from "@/components/vitrina/VideoPieza";
import { PIEZAS, piezaBySlug } from "@/lib/vitrina/catalog";
import { MUESTRA_NOTA } from "@/lib/vitrina/data";
import { acItems, bigFiveProps, cvProps, humanProps, vozProps } from "@/lib/vitrina/muestra";
import { vozLiveConfigured } from "@/lib/vitrina/voz";
import { FLAGS } from "@/lib/flags";
import { humanDemoEnabled } from "@/lib/vitrina/human-demo-server";
import Link from "next/link";

export const dynamic = "force-dynamic"; // la llamada en vivo depende de variables de entorno

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const p = piezaBySlug(params.slug);
  return { title: p ? `${p.nombre} · Aivals` : "Aivals" };
}

export default function PiezaPage({ params }: { params: { slug: string } }) {
  const pieza = piezaBySlug(params.slug);
  if (!pieza || pieza.slug === "reporte") notFound();
  const voz = pieza.slug === "role-play" ? vozProps() : null;

  return (
    <Marco pieza={pieza}>
      <Hero pieza={pieza} />
      <VideoPieza pieza={pieza} />

      <section className="vt-sec">
        <h2 className="vt-h2">Qué responde</h2>
        <ol className="vt-qs">
          {pieza.responde.map((q, i) => (
            <li key={q}><span>0{i + 1}</span>{q}</li>
          ))}
        </ol>
      </section>

      {voz && (
        <section className="vt-sec">
          <h2 className="vt-h2">Pruébalo en vivo</h2>
          <p className="vt-lead">Tú eres la jefa. {voz.colaborador} es un colaborador simulado que llega a la defensiva y guarda una razón de fondo que solo aparece si la exploras.</p>
          <VozLive abierta={FLAGS.vitrinaSinClave} configured={vozLiveConfigured()} contexto={voz.contexto} instrucciones={voz.instrucciones} colaborador={voz.colaborador} />
        </section>
      )}

      {pieza.slug === "human" && humanDemoEnabled() && (
        <section className="vt-sec">
          <h2 className="vt-h2">Pruébalo tú</h2>
          <p className="vt-lead">Contesta el HUMAN completo como candidata y al final ve tus resultados: tus tres gráficas DISC, tus motivadores, tu mapa de pensamiento y su lectura. Toma de 15 a 25 minutos.</p>
          <Link href="/vitrina/human/demo" className="vt-btn vt-btn--solid" style={{ marginTop: 14 }}>Contestar el HUMAN</Link>
        </section>
      )}

      {pieza.slug === "assessment-center" && FLAGS.vitrinaAcDemo && (
        <section className="vt-sec">
          <h2 className="vt-h2">Pruébalo tú</h2>
          <p className="vt-lead">Resuelve una charola corta para una Gerencia de Ventas Regional y ve tu resultado en las tres capas. Toma de 10 a 12 minutos.</p>
          <Link href="/vitrina/assessment-center/demo" className="vt-btn vt-btn--solid" style={{ marginTop: 14 }}>Resolver la charola</Link>
        </section>
      )}

      <section className="vt-sec">
        <h2 className="vt-h2">{voz ? "Una conversación de muestra" : "Así se ve"}</h2>
        <p className="vt-lead">{MUESTRA_NOTA}</p>
        {pieza.slug === "human" && <div style={{ marginTop: 16 }}><HumanDemo {...humanProps()} /></div>}
        {pieza.slug === "big-five" && <BigFiveDemo {...bigFiveProps()} />}
        {pieza.slug === "assessment-center" && <AcDemo items={acItems()} />}
        {pieza.slug === "cv" && <CvDemo {...cvProps()} />}
        {voz && <Transcripcion turnos={voz.turnos} colaborador={voz.colaborador} scores={voz.scores} />}
      </section>

      {pieza.capacitacion && (
        <section className="vt-sec">
          <h2 className="vt-h2">También para capacitar</h2>
          <p className="vt-lead" style={{ fontSize: 17, color: "var(--ink)" }}>{pieza.capacitacion}</p>
        </section>
      )}

      <Quien pieza={pieza} />
    </Marco>
  );
}

export function generateStaticParams() {
  return PIEZAS.filter((p) => p.slug !== "reporte").map((p) => ({ slug: p.slug }));
}
