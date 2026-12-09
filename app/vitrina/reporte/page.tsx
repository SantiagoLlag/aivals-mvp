import type { Metadata } from "next";
import Marco, { Quien } from "@/components/vitrina/Marco";
import { Bars, Capa, Icon } from "@/components/vitrina/ui";
import VideoPieza from "@/components/vitrina/VideoPieza";
import { Dictamen, ReporteMetodos } from "@/components/vitrina/demos";
import { piezaBySlug } from "@/lib/vitrina/catalog";
import { reporteProps } from "@/lib/vitrina/muestra";

export const metadata: Metadata = { title: "Reporte integrado · Aivals" };

export default function ReportePage() {
  const pieza = piezaBySlug("reporte")!;
  const r = reporteProps();
  const fecha = new Date(r.fecha).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const cols = [
    { t: "Lo que sostiene la evidencia", icon: "check", items: r.fortalezas },
    { t: "A vigilar", icon: "eye", items: r.vigilar },
    { t: "Explorar en entrevista", icon: "ask", items: r.explorar },
  ];
  return (
    <Marco pieza={pieza}>
      <header className="vt-hero">
        <div className="vt-over">Pieza {pieza.n} · Reporte de muestra · datos sintéticos</div>
        <h1 className="vt-h1">{r.nombre}</h1>
        <p className="vt-prom" style={{ maxWidth: "40ch" }}>{r.puesto.replace(/\s*\(fictici[ao]\)/i, "")}</p>
        <dl className="vt-facts">
          <div><dt>Pruebas aplicadas</dt><dd>5 de 5</dd></div>
          <div><dt>Concluido</dt><dd>{fecha}</dd></div>
          <div><dt>Dictamen</dt><dd>Pendiente de la evaluadora</dd></div>
        </dl>
      </header>

      <VideoPieza pieza={pieza} />

      <section className="vt-sec">
        <h2 className="vt-h2">Lo esencial</h2>
        <p className="vt-lead">Tres listas cortas. Todo lo demás está a un clic.</p>
        <div className="vt-stack">
          <Capa kind="ia" title="Síntesis">
            <div className="vt-quien" style={{ marginTop: 0 }}>
              {cols.map((c) => (
                <div key={c.t}>
                  <div className="vt-over" style={{ marginBottom: 10 }}>{c.t}</div>
                  <ul className="vt-list">{c.items.map((x) => <li key={x}><Icon name={c.icon} /><span>{x}</span></li>)}</ul>
                </div>
              ))}
            </div>
          </Capa>
        </div>
      </section>

      <section className="vt-sec">
        <h2 className="vt-h2">Cinco métodos, una persona</h2>
        <p className="vt-lead">Elige un método. Arriba, lo que se midió. Abajo, la lectura que propone la IA.</p>
        <ReporteMetodos metodos={r.metodos} />
      </section>

      <section className="vt-sec">
        <h2 className="vt-h2">Dónde coinciden y dónde no</h2>
        <p className="vt-lead">Cuando métodos distintos apuntan al mismo lado, la conclusión gana respaldo. Cuando no, hay una pregunta que hacer.</p>
        <div className="vt-stack">
          <Capa kind="ev" title="Agregado por método">
            <Bars items={r.agregados} />
            <p className="vt-note">
              {r.rango != null ? `Los tres métodos quedan dentro de ${r.rango} puntos entre sí. ` : ""}
              {r.brechas.join(" ")}
              {" "}Regla fija y auditable. No es una calificación global ni un orden entre candidatos.
            </p>
          </Capa>
          <Capa kind="ia" title="Trayectoria frente a perfil">
            <div className="vt-quien" style={{ marginTop: 0, gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
              <div>
                <div className="vt-over" style={{ marginBottom: 10 }}>Se confirman</div>
                <ul className="vt-list">{r.congruencias.map((c) => <li key={c}><Icon name="check" /><span>{c}</span></li>)}</ul>
              </div>
              <div>
                <div className="vt-over" style={{ marginBottom: 10 }}>Sin evidencia</div>
                <ul className="vt-list">{r.discrepancias.map((c) => <li key={c}><Icon name="eye" /><span>{c}</span></li>)}</ul>
              </div>
            </div>
          </Capa>
        </div>
      </section>

      <section className="vt-sec">
        <h2 className="vt-h2">La conclusión es humana</h2>
        <div className="vt-stack"><Dictamen evaluadora="Evaluadora responsable" /></div>
      </section>

      <Quien pieza={pieza} />
    </Marco>
  );
}
