import Link from "next/link";
import Hub from "@/components/vitrina/Hub";
import { PIEZAS } from "@/lib/vitrina/catalog";
import { FLAGS } from "@/lib/flags";
import { humanDemoEnabled } from "@/lib/vitrina/human-demo-server";

export const dynamic = "force-dynamic"; // el demo del HUMAN depende de DEMO_MODE

export default function VitrinaPage() {
  const human = humanDemoEnabled();
  return (
    <div className="vt-stage">
      <div className="vt-stage__in">
        <header>
          <div className="vt-over">Aivals · presentación privada</div>
          <div className="vt-over">La IA amplifica a la evaluadora. Nunca decide.</div>
          {(FLAGS.vitrinaEntrevista || FLAGS.vitrinaAcDemo || human) && (
            <nav className="vt-vivo" aria-label="Demostraciones en vivo">
              {FLAGS.vitrinaEntrevista && <Link href="/vitrina/entrevista" className="vt-over vt-ent-link">En vivo · Entrevistadora por voz</Link>}
              {human && <Link href="/vitrina/human/demo" className="vt-over vt-ent-link">En vivo · Test HUMAN</Link>}
              {FLAGS.vitrinaAcDemo && <Link href="/vitrina/assessment-center/demo" className="vt-over vt-ent-link">En vivo · Assessment Center</Link>}
            </nav>
          )}
        </header>
        <Hub piezas={PIEZAS} />
        <footer>
          <span><b>Evidencia</b> calculada sin IA</span>
          <span><b>Interpretación</b> propuesta por la IA</span>
          <span><b>Dictamen</b> de la evaluadora</span>
          <span>Datos de muestra sintéticos</span>
        </footer>
      </div>
    </div>
  );
}
