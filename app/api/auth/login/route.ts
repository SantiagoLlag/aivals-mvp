import { NextResponse } from "next/server";
import { authConfigured, supabaseAuthClient, rejectInDemo } from "@/lib/auth/server";
import { isAuthorizedRecruiter, parseAllowlist, safeNextPath } from "@/lib/auth/policy";

// Login del psicólogo (email + contraseña de Supabase Auth). Recibe el <form> de /login y
// responde con un redirect 303. La sesión queda en cookies httpOnly gestionadas por @supabase/ssr.
export async function POST(req: Request) {
  const demo = rejectInDemo(); // modo demo: 403 antes de leer el body o gastar
  if (demo) return demo;
  const form = await req.formData().catch(() => null);
  const email = String(form?.get("email") ?? "").trim();
  const password = String(form?.get("password") ?? "");
  const next = safeNextPath(String(form?.get("next") ?? "/"));
  const back = (error: string) =>
    NextResponse.redirect(new URL(`/login?${new URLSearchParams({ next, error })}`, req.url), 303);

  if (!authConfigured()) return back("config");
  if (!email || !password) return back("invalid");

  const supabase = supabaseAuthClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return back("invalid");

  // Autenticado pero fuera de la lista: no se deja la sesión abierta.
  if (!isAuthorizedRecruiter(data.user.email, parseAllowlist(process.env.RECRUITER_EMAILS))) {
    await supabase.auth.signOut();
    return back("forbidden");
  }
  return NextResponse.redirect(new URL(next, req.url), 303);
}
