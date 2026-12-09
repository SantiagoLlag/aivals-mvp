// Marco común de las páginas de documento: barra superior con las seis piezas y pie con anterior/siguiente.
import Link from "next/link";
import { PIEZAS, type Pieza } from "@/lib/vitrina/catalog";
import { Icon } from "./ui";

export default function Marco({ pieza, children }: { pieza: Pieza; children: React.ReactNode }) {
  const i = PIEZAS.findIndex((p) => p.slug === pieza.slug);
  const prev = PIEZAS[(i + PIEZAS.length - 1) % PIEZAS.length];
  const next = PIEZAS[(i + 1) % PIEZAS.length];
  return (
    <div className="vt-doc">
      <div className="vt-top">
        <div className="vt-top__in">
          <Link href="/vitrina" className="back"><Icon name="back" /> Aivals</Link>
          <nav aria-label="Piezas">
            {PIEZAS.map((p) => (
              <Link key={p.slug} href={`/vitrina/${p.slug}`} aria-current={p.slug === pieza.slug ? "page" : undefined} aria-label={p.nombre} title={p.nombre}>{p.n}</Link>
            ))}
          </nav>
        </div>
      </div>
      <div className="vt-wrap">
        {children}
        <div className="vt-foot">
          <Link href={`/vitrina/${prev.slug}`} className="vt-btn"><Icon name="back" /> {prev.nombre}</Link>
          <Link href={`/vitrina/${next.slug}`} className="vt-btn vt-btn--solid">{next.nombre} <Icon name="next" /></Link>
        </div>
      </div>
    </div>
  );
}

export function Hero({ pieza }: { pieza: Pieza }) {
  return (
    <header className="vt-hero">
      <div className="vt-over">Pieza {pieza.n} · {pieza.familia}</div>
      <h1 className="vt-h1">{pieza.nombre}</h1>
      <p className="vt-prom">{pieza.promesa}</p>
      <dl className="vt-facts">
        {pieza.datos.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
    </header>
  );
}

export function Quien({ pieza }: { pieza: Pieza }) {
  const cols = [
    { cls: "", icon: "calc", t: "Sin IA", items: pieza.sinIA },
    { cls: " vt-capa--ia", icon: "spark", t: "La IA propone", items: pieza.ia },
    { cls: " vt-capa--tu", icon: "pen", t: "Tú decides", items: pieza.tu },
  ];
  return (
    <section className="vt-sec">
      <h2 className="vt-h2">Quién hace qué</h2>
      <div className="vt-quien">
        {cols.map((c) => (
          <section key={c.t} className={`vt-capa${c.cls}`}>
            <header className="vt-over"><Icon name={c.icon} />{c.t}</header>
            <div className="body"><ul>{c.items.map((x) => <li key={x}>{x}</li>)}</ul></div>
          </section>
        ))}
      </div>
    </section>
  );
}
