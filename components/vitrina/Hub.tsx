"use client";
// Portada de la vitrina: las piezas alrededor de un centro y un panel que explica la elegida.
// Una sola decisión por pantalla: qué pieza abrir.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Pieza } from "@/lib/vitrina/catalog";
import { Icon } from "./ui";

const R = 50;
const RING = 41;

export default function Hub({ piezas }: { piezas: Pieza[] }) {
  const [cur, setCur] = useState(-1);
  const router = useRouter();
  const pos = piezas.map((_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / piezas.length;
    return { x: R + RING * Math.cos(a), y: R + RING * Math.sin(a) };
  });
  const p = cur >= 0 ? piezas[cur] : null;

  return (
    <div className="vt-stage__main">
      <div className="vt-ring" role="group" aria-label="Piezas de Aivals">
        <svg className="sp" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <circle className="orbit" cx={R} cy={R} r={RING} vectorEffect="non-scaling-stroke" />
          {pos.map((q, i) => (
            <line key={i} x1={R} y1={R} x2={q.x} y2={q.y} vectorEffect="non-scaling-stroke" className={i === cur ? "on" : ""} />
          ))}
        </svg>
        <div className="vt-seal">
          <div>
            <div className="nm">Aivals</div>
            <div className="tg">evaluaciones<br />y capacitaciones</div>
          </div>
        </div>
        {piezas.map((it, i) => (
          <button
            key={it.slug}
            type="button"
            className={`vt-node${i === cur ? " on" : ""}`}
            style={{ left: `${pos[i].x}%`, top: `${pos[i].y}%` }}
            aria-label={`${it.nombre}: ${it.promesa}`}
            onMouseEnter={() => setCur(i)}
            onFocus={() => setCur(i)}
            onClick={() => (i === cur ? router.push(`/vitrina/${it.slug}`) : setCur(i))}
          >
            <span className="dot"><Icon name={it.slug} /></span>
            <span className="lbl">{it.corto}</span>
            <span className="sub">{it.sub}</span>
          </button>
        ))}
      </div>

      <div className="vt-dock" aria-live="polite">
        {p ? (
          <>
            <div>
              <div className="vt-over">{p.n} · {p.familia}</div>
              <h2>{p.nombre}</h2>
              <p className="prom">{p.promesa}</p>
              <p className="res">{p.resumen}</p>
            </div>
            <dl>
              {p.datos.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            <div className="cta">
              <Link href={`/vitrina/${p.slug}`} className="vt-btn vt-btn--solid">
                {p.slug === "reporte" ? "Abrir el reporte" : "Ver la demo"} <Icon name="next" />
              </Link>
            </div>
          </>
        ) : (
          <div>
            <div className="vt-over">Seis piezas</div>
            <h2>Elige una pieza</h2>
            <p className="prom">Cada herramienta se contrata por separado o en conjunto.</p>
            <p className="res">
              Cinco herramientas para evaluar y capacitar, y un reporte que las integra. En todas vale la misma regla: la evidencia se calcula sin IA, la IA propone una lectura y la evaluadora decide.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
