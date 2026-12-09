// Rutas de la vitrina de servicios (FF_VITRINA). Función pura: la usa el middleware.
export function isVitrinaPath(pathname: string): boolean {
  return pathname === "/vitrina" || pathname.startsWith("/vitrina/") || pathname.startsWith("/api/vitrina/");
}
