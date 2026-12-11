// Video narrado de ~30 s por pieza (FF_VITRINA), y también de la entrevistadora (slug "entrevista").
// Los MP4 viven en public/vitrina/videos/<slug>.mp4
// y llevan los subtítulos quemados, así que no hace falta pista de texto aparte.
import type { Pieza } from "@/lib/vitrina/catalog";

export default function VideoPieza({ pieza }: { pieza: { slug: Pieza["slug"] | "entrevista"; nombre: string } }) {
  return (
    <section className="vt-sec no-print">
      <h2 className="vt-h2">En 30 segundos</h2>
      <p className="vt-lead">Un recorrido narrado y con subtítulos. Lo que sigue en esta página es el detalle.</p>
      <video
        className="vt-video"
        controls
        playsInline
        preload="metadata"
        width={1280}
        height={720}
        aria-label={`Video de ${pieza.nombre}, 30 segundos, con narración y subtítulos`}
      >
        <source src={`/vitrina/videos/${pieza.slug}.mp4#t=0.1`} type="video/mp4" />
      </video>
    </section>
  );
}
