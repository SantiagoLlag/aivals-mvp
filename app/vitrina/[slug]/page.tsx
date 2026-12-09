import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Marco, { Hero, Quien } from "@/components/vitrina/Marco";
import { AcDemo, BigFiveDemo, CvDemo, HumanDemo, Transcripcion } from "@/components/vitrina/demos";
import VozLive from "@/components/vitrina/VozLive";
import { PIEZAS, piezaBySlug } from "@/lib/vitrina/catalog";
import { MUESTRA_NOTA } from "@/lib/vitrina/data";
import { acItems, bigFiveProps, cvProps, humanProps, vozProps } from "@/lib/vitrina/muestra";
import { vozLiveConfigured } from "@/lib/vitrina/voz";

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
          <VozLive configured={vozLiveConfigured()} contexto={voz.contexto} instrucciones={voz.instrucciones} colaborador={voz.colaborador} />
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
