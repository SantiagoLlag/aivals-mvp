"use client";
// Guarda la clave de sesión guiada (?k=...) desde cualquier pantalla de la vitrina, para que un
// solo enlace a la portada deje activas las demos en vivo. Usa la misma entrada de localStorage
// que las pantallas en vivo y quita la clave de la barra de direcciones. No pinta nada.
import { useEffect } from "react";

const LS = "vt_voz_k";

export default function ClaveSesion() {
  useEffect(() => {
    const url = new URL(window.location.href);
    const q = url.searchParams.get("k");
    if (!q) return;
    try { window.localStorage.setItem(LS, q); } catch {}
    url.searchParams.delete("k");
    window.history.replaceState(null, "", url.pathname + url.search);
  }, []);
  return null;
}
