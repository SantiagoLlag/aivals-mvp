// Guardia de acceso del psicólogo, server-side. Se llama EN CADA página y ruta protegida
// (el middleware es solo una segunda capa: si un día se desconfigura su matcher, cada
// handler sigue cerrado por sí mismo).
//
//   Páginas:   await requireRecruiterPage("/reporte/" + params.id);   // redirige a /login
//   Rutas API: const denied = await requireRecruiterApi(); if (denied) return denied;  // 401/403
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { devBypassActive, isAuthorizedRecruiter, parseAllowlist } from "./policy";

export interface Recruiter {
  id: string;
  email: string;
}

type SessionState =
  | { kind: "ok"; recruiter: Recruiter }
  | { kind: "anonymous" } // sin sesión (o auth sin configurar)
  | { kind: "forbidden" }; // sesión válida, correo fuera de RECRUITER_EMAILS

export function authConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

// Cliente de Supabase Auth ligado a las cookies de la petición. Usa la clave ANON (pública):
// solo sirve para validar/emitir la sesión; los datos se siguen leyendo con service_role en
// lib/store. En server components no se pueden escribir cookies: el refresh del token lo hace
// el middleware; aquí el setAll se ignora en ese caso.
export function supabaseAuthClient() {
  const store = cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server component: solo lectura. El middleware ya refrescó la sesión.
        }
      },
    },
  });
}

async function sessionState(): Promise<SessionState> {
  if (devBypassActive(process.env)) {
    return { kind: "ok", recruiter: { id: "dev-bypass", email: "dev@localhost" } };
  }
  if (!authConfigured()) return { kind: "anonymous" }; // falla cerrado
  // Sin cookie de sesión no hay nada que validar: no se llama a Supabase.
  if (!cookies().getAll().some((c) => c.name.startsWith("sb-"))) return { kind: "anonymous" };

  // getUser() valida el JWT contra Supabase Auth (no confía en la cookie a ciegas).
  const { data, error } = await supabaseAuthClient().auth.getUser();
  const user = data?.user;
  if (error || !user) return { kind: "anonymous" };
  if (!isAuthorizedRecruiter(user.email, parseAllowlist(process.env.RECRUITER_EMAILS))) {
    return { kind: "forbidden" };
  }
  return { kind: "ok", recruiter: { id: user.id, email: user.email! } };
}

// Server components (páginas). `here` es la ruta actual, para volver a ella tras el login.
export async function requireRecruiterPage(here: string): Promise<Recruiter> {
  const s = await sessionState();
  if (s.kind === "ok") return s.recruiter;
  const q = new URLSearchParams({ next: here });
  if (s.kind === "forbidden") q.set("error", "forbidden");
  redirect(`/login?${q.toString()}`);
}

// Route handlers. Devuelve la respuesta de rechazo, o null si el psicólogo está autorizado.
export async function requireRecruiterApi(): Promise<NextResponse | null> {
  const s = await sessionState();
  if (s.kind === "ok") return null;
  if (s.kind === "forbidden") return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  return NextResponse.json({ error: "No autenticado" }, { status: 401 });
}

export async function currentRecruiter(): Promise<Recruiter | null> {
  const s = await sessionState();
  return s.kind === "ok" ? s.recruiter : null;
}
