// Segunda capa de acceso (la primera es requireRecruiter* dentro de cada página/ruta).
// 1) Refresca la sesión de Supabase Auth (los server components no pueden escribir cookies).
// 2) Corta temprano: sin sesión de psicólogo autorizado, las páginas redirigen a /login y las
//    rutas /api responden 401/403. El flujo del candidato (/test, /api/test) pasa sin tocarse.
// 3) Modo demo (DEMO_MODE=1): toda ruta /api responde 403 y las páginas pasan sin sesión; no se
//    contacta Supabase. Cada handler y cada página repite la decisión por su cuenta.
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { devBypassActive, isAuthorizedRecruiter, isPublicPath, parseAllowlist } from "@/lib/auth/policy";
import { DEMO_REFUSAL_MESSAGE, demoModeActive } from "@/lib/demo/mode";
import { FLAGS } from "@/lib/flags";
import { isVitrinaPath } from "@/lib/vitrina/paths";

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // Los videos de la vitrina son archivos estáticos: con FF_VITRINA apagada no se sirven.
  if (!FLAGS.vitrina && pathname.startsWith("/vitrina/videos/")) return new NextResponse(null, { status: 404 });
  if (demoModeActive(process.env)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: DEMO_REFUSAL_MESSAGE, demo: true }, { status: 403 });
    }
    return NextResponse.next();
  }
  if (isPublicPath(pathname) || devBypassActive(process.env)) return NextResponse.next();
  // Vitrina de servicios (FF_VITRINA): pública, solo lee datos sintéticos del repo. Su única
  // ruta /api (llamada de voz) exige además VITRINA_VOZ_KEY dentro del handler.
  if (FLAGS.vitrina && isVitrinaPath(pathname)) return NextResponse.next();
  // Despliegue dedicado a la vitrina (VITRINA_HOME=1): la portada lleva a /vitrina en vez de al login.
  if (FLAGS.vitrina && process.env.VITRINA_HOME === "1" && pathname === "/" && req.nextUrl.searchParams.get("panel") !== "1") {
    const to = req.nextUrl.clone();
    to.pathname = "/vitrina";
    to.search = "";
    return NextResponse.redirect(to);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let res = NextResponse.next({ request: req });
  let email: string | undefined;
  let authenticated = false;

  if (url && anon && req.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    const supabase = createServerClient(url, anon, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list, headers) => {
          for (const { name, value } of list) req.cookies.set(name, value);
          res = NextResponse.next({ request: req });
          for (const { name, value, options } of list) res.cookies.set(name, value, options);
          for (const [k, v] of Object.entries(headers ?? {})) res.headers.set(k, v);
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    authenticated = !!data?.user;
    email = data?.user?.email;
  }

  if (authenticated && isAuthorizedRecruiter(email, parseAllowlist(process.env.RECRUITER_EMAILS))) return res;

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: authenticated ? "Sin permiso" : "No autenticado" },
      { status: authenticated ? 403 : 401 }
    );
  }
  const login = req.nextUrl.clone();
  login.pathname = "/login";
  login.search = "";
  login.searchParams.set("next", pathname + search);
  if (authenticated) login.searchParams.set("error", "forbidden");
  return NextResponse.redirect(login);
}

export const config = {
  // Todo excepto assets estáticos de Next y archivos con extensión pública.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
