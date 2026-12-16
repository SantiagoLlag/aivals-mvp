// Entrevistadora por voz de demostración (FF_VITRINA_ENTREVISTA). La pantalla abre con el puesto
// para el que es la entrevista; la llamada en vivo exige la clave de sesión (?k=...).
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import EntrevistaLive from "@/components/vitrina/EntrevistaLive";
import VideoPieza from "@/components/vitrina/VideoPieza";
import { Icon } from "@/components/vitrina/ui";
import { FLAGS } from "@/lib/flags";
import { ENTREVISTADORA, PUESTOS, entrevistaLiveConfigured } from "@/lib/vitrina/entrevista";
import { ENTREVISTA_VOZ_NOMBRE, entrevistaVozConfigured } from "@/lib/vitrina/entrevista-voz";

export const dynamic = "force-dynamic"; // la llamada en vivo depende de variables de entorno
export const metadata: Metadata = { title: "Entrevistadora por voz · Aivals" };

const QUIEN = [
  { cls: "", icon: "calc", t: "Sin IA", items: ["Transcribe la entrevista completa.", "Conserva cada respuesta palabra por palabra."] },
  { cls: " vt-capa--ia", icon: "spark", t: "La IA propone", items: ["Conduce la entrevista. Quien entrevista nunca califica.", "Otro modelo valora la evidencia y cita las frases que la sustentan."] },
  { cls: " vt-capa--tu", icon: "pen", t: "Tú decides", items: ["Defines el puesto y las competencias a explorar.", "Confirmas los puntajes y haces tu propia entrevista."] },
];

export default function EntrevistaPage() {
  if (!FLAGS.vitrinaEntrevista) notFound();
  const puestos = PUESTOS.map((p) => ({
    slug: p.slug, puesto: p.puesto, empresa: p.empresaCorta, contexto: p.contexto,
    competencias: p.competencias.map((c) => ({ nombre: c.nombre, busca: c.busca })),
  }));
  return (
    <div className="vt-doc">
      <div className="vt-top">
        <div className="vt-top__in">
          <Link href="/vitrina" className="back"><Icon name="back" /> Aivals</Link>
        </div>
      </div>
      <div className="vt-wrap">
        <header className="vt-hero">
          <div className="vt-over">Demostración en vivo · Evaluación</div>
          <h1 className="vt-h1">Entrevistadora por voz</h1>
          <p className="vt-prom">Una primera entrevista por competencias, hecha por voz y lista para que tú la leas.</p>
          <dl className="vt-facts">
            <div><dt>Formato</dt><dd>Llamada en vivo, 8 minutos</dd></div>
            <div><dt>Guion</dt><dd>A la medida del puesto</dd></div>
            <div><dt>Entrega</dt><dd>{FLAGS.vitrinaEntrevistaVisual ? "Mapa de evidencia por competencia" : "Transcripción y evidencia por competencia"}</dd></div>
          </dl>
        </header>

        <VideoPieza pieza={{ slug: "entrevista", nombre: "Entrevistadora por voz" }} />

        <section className="vt-sec">
          <h2 className="vt-h2">Elige el puesto y pruébala</h2>
          <p className="vt-lead">Los tres puestos y sus empresas son ficticios. En un proceso real, el puesto y las competencias los defines tú.</p>
          <EntrevistaLive abierta={FLAGS.vitrinaSinClave} configured={entrevistaLiveConfigured()} entrevistadora={ENTREVISTADORA} puestos={puestos} visual={FLAGS.vitrinaEntrevistaVisual} voz={entrevistaVozConfigured() ? ENTREVISTA_VOZ_NOMBRE : null} />
        </section>

        <section className="vt-sec">
          <h2 className="vt-h2">Quién hace qué</h2>
          <div className="vt-quien">
            {QUIEN.map((c) => (
              <section key={c.t} className={`vt-capa${c.cls}`}>
                <header className="vt-over"><Icon name={c.icon} />{c.t}</header>
                <div className="body"><ul>{c.items.map((x) => <li key={x}>{x}</li>)}</ul></div>
              </section>
            ))}
          </div>
        </section>

        <div className="vt-foot">
          <Link href="/vitrina" className="vt-btn"><Icon name="back" /> Todas las piezas</Link>
          <Link href="/vitrina/role-play" className="vt-btn vt-btn--solid">Role-play por voz <Icon name="next" /></Link>
        </div>
      </div>
    </div>
  );
}
