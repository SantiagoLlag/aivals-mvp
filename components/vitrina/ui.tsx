// Piezas compartidas de la vitrina. Un solo juego de íconos: SVG de línea, trazo 1.5, sin emojis.
import type { PiezaSlug } from "@/lib/vitrina/catalog";

const P: Record<string, React.ReactNode> = {
  human: <><circle cx="12" cy="8" r="3.4" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
  "big-five": <><path d="M12 3.5 20 9.3 17 19H7L4 9.3z" /><path d="M12 8.2 15.6 10.8 14.2 15h-4.4L8.4 10.8z" /></>,
  "assessment-center": <><path d="M4 13.5 6.5 5h11L20 13.5V19H4z" /><path d="M4 13.5h4.5l1 2.5h5l1-2.5H20" /></>,
  cv: <><path d="M7 3.5h7l4 4V20.5H7z" /><path d="M14 3.5v4h4M10 12h5M10 15.5h5" /></>,
  "role-play": <><rect x="9" y="3.5" width="6" height="10" rx="3" /><path d="M6 11.5a6 6 0 0 0 12 0M12 17.5v3" /></>,
  reporte: <><rect x="4.5" y="4" width="15" height="16" rx="2" /><path d="M8 9h8M8 12.5h8M8 16h4.5" /></>,
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  next: <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  calc: <><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M8.5 8h7M8.5 12.5h.01M12 12.5h.01M15.5 12.5h.01M8.5 16h.01M12 16h.01M15.5 16h.01" /></>,
  spark: <path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.6 6.6l2.6 2.6M14.8 14.8l2.6 2.6M17.4 6.6l-2.6 2.6M9.2 14.8l-2.6 2.6" />,
  pen: <><path d="M4.5 19.5 5.5 15 15.8 4.7a1.8 1.8 0 0 1 2.6 0l.9.9a1.8 1.8 0 0 1 0 2.6L9 18.5z" /><path d="M14 6.5 17.5 10" /></>,
  check: <path d="M5 12.5 10 17.5 19 7" />,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  ask: <><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.9M12 16.6h.01" /></>,
  play: <path d="M8 5.5 18.5 12 8 18.5z" />,
  phone: <path d="M6.5 4h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16 16 0 0 1 4.5 6.200A2 2 0 0 1 6.500 4z" />,
  down: <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />,
  print: <><path d="M7 8V4h10v4M7 17H5a1.5 1.500 0 0 1-1.500-1.500v-6A1.500 1.500 0 0 1 5 8h14a1.500 1.500 0 0 1 1.500 1.500v6A1.500 1.500 0 0 1 19 17h-2" /><rect x="7" y="14" width="10" height="6" /></>,
};

export function Icon({ name, className }: { name: PiezaSlug | keyof typeof P | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {P[name] ?? null}
    </svg>
  );
}

// Las tres capas del método. Siempre en este orden, con el mismo color y el mismo ícono:
// evidencia (calculada o capturada, sin IA) → interpretación (IA) → dictamen (la evaluadora).
const CAPA = {
  ev: { cls: "", icon: "calc", label: "Evidencia", who: "sin IA" },
  ia: { cls: " vt-capa--ia", icon: "spark", label: "Interpretación", who: "la propone la IA" },
  tu: { cls: " vt-capa--tu", icon: "pen", label: "Dictamen", who: "lo decides tú" },
} as const;

export function Capa({ kind, title, children }: { kind: keyof typeof CAPA; title?: string; children: React.ReactNode }) {
  const c = CAPA[kind];
  return (
    <section className={`vt-capa${c.cls}`}>
      <header className="vt-over">
        <Icon name={c.icon} />
        {title ?? c.label}
        <em>{c.who}</em>
      </header>
      <div className="body">{children}</div>
    </section>
  );
}

// Escala 1-5 en puntos. Nunca semáforo: el color identifica quién puso el puntaje, no si es bueno.
export function Dots({ value, tu }: { value: number; tu?: boolean }) {
  return (
    <span className={`vt-dots${tu ? " vt-dots--tu" : ""}`} role="img" aria-label={`${value} de 5`}>
      {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= value ? "f" : ""} />)}
    </span>
  );
}

export interface BarItem { key: string; label: string; value: number; color?: string; marker?: number }

export function Bars({ items, selected, onSelect }: { items: BarItem[]; selected?: string; onSelect?: (k: string) => void }) {
  return (
    <div className="vt-bars">
      {items.map((it) => {
        const inner = (
          <>
            <span>{it.label}</span>
            <span className="trk">
              <span className="fill" style={{ width: `${Math.max(0, Math.min(100, it.value))}%`, background: it.color ?? "var(--teal)" }} />
              {it.marker != null && <span className="mk" style={{ left: `calc(${it.marker}% - 1px)` }} />}
            </span>
            <span className="num">{Math.round(it.value)}</span>
          </>
        );
        return onSelect ? (
          <button key={it.key} type="button" className="vt-bar vt-bar--btn" aria-pressed={selected === it.key} onClick={() => onSelect(it.key)}>{inner}</button>
        ) : (
          <div key={it.key} className="vt-bar">{inner}</div>
        );
      })}
    </div>
  );
}

// Resalta dentro de un texto las citas dadas (coincidencia exacta).
export function Marked({ text, quotes }: { text: string; quotes: string[] }) {
  const qs = quotes.filter((q) => q && text.includes(q));
  if (qs.length === 0) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let rest = text;
  let k = 0;
  while (rest.length) {
    let best = -1;
    let bq = "";
    for (const q of qs) {
      const i = rest.indexOf(q);
      if (i !== -1 && (best === -1 || i < best)) { best = i; bq = q; }
    }
    if (best === -1) { parts.push(rest); break; }
    if (best > 0) parts.push(rest.slice(0, best));
    parts.push(<mark key={k++} className="vt-mark">{bq}</mark>);
    rest = rest.slice(best + bq.length);
  }
  return <>{parts}</>;
}
