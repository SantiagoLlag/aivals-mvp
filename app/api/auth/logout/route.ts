import { NextResponse } from "next/server";
import { authConfigured, supabaseAuthClient } from "@/lib/auth/server";

// Cierra la sesión del psicólogo y vuelve a /login.
export async function POST(req: Request) {
  if (authConfigured()) await supabaseAuthClient().auth.signOut();
  return NextResponse.redirect(new URL("/login", req.url), 303);
}
