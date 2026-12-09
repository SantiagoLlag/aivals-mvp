import Hub from "@/components/vitrina/Hub";
import { PIEZAS } from "@/lib/vitrina/catalog";

export default function VitrinaPage() {
  return (
    <div className="vt-stage">
      <div className="vt-stage__in">
        <header>
          <div className="vt-over">Aivals · presentación privada</div>
          <div className="vt-over">La IA amplifica a la evaluadora. Nunca decide.</div>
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
