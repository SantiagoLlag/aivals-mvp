import { NextResponse } from "next/server";
import { authConfigured, supabaseAuthClient, rejectInDemo } from "@/lib/auth/server";

// Cierra la sesión del psicólogo y vuelve a /login.
export async function POST(req: Request) {
  const demo = rejectInDemo(); // modo demo: 403 antes de leer el body o gastar
  if (demo) return demo;
  if (authConfigured()) await supabaseAuthClient().auth.signOut();
  return NextResponse.redirect(new URL("/login", req.url), 303);
}
