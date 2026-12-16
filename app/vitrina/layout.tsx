// Vitrina de servicios (FF_VITRINA). Pública, en español, con datos sintéticos del repo.
// Con el flag apagado toda la sección responde 404 y el resto de la app no cambia.
import "./vitrina.css";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FLAGS } from "@/lib/flags";
import ClaveSesion from "@/components/vitrina/ClaveSesion";

export const metadata: Metadata = {
  title: "Aivals · Evaluaciones y capacitaciones",
  description: "Herramientas de evaluación y capacitación donde la evidencia se calcula sin IA y la evaluadora decide.",
  robots: { index: false, follow: false },
};

export default function VitrinaLayout({ children }: { children: React.ReactNode }) {
  if (!FLAGS.vitrina) notFound();
  return (
    <div className="vt">
      {FLAGS.vitrinaClavePortada && <ClaveSesion />}
      {children}
    </div>
  );
}
