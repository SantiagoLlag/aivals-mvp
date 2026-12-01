// Acceso del psicólogo. Formulario HTML simple (sin JS de cliente): POST a /api/auth/login.
import { getServerT } from "@/lib/i18n-server";
import { authConfigured } from "@/lib/auth/server";
import { safeNextPath } from "@/lib/auth/policy";
import { isDemoMode } from "@/lib/demo/mode";
import Link from "next/link";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  const { t } = getServerT();
  return { title: t("Aivals — Entrar", "Aivals — Sign in") };
}

export default function LoginPage({ searchParams }: { searchParams: { next?: string; error?: string } }) {
  const { t } = getServerT();
  if (isDemoMode()) {
    // Demo pública: no hay cuentas ni login; el panel se lee sin sesión.
    return (
      <div className="max-w-sm mx-auto">
        <div className="card">
          <h1 className="text-xl font-semibold tracking-tight text-accent900">{t("Demo pública", "Public demo")}</h1>
          <p className="text-sm text-neutral-600 mt-1">
            {t("En la demo no hace falta entrar: el panel con datos sintéticos está abierto en solo lectura.", "No sign-in is needed in the demo: the dashboard with synthetic data is open, read-only.")}
          </p>
          <Link href="/" className="btn-primary mt-4">{t("Ir al panel de ejemplo", "Go to the sample dashboard")}</Link>
        </div>
      </div>
    );
  }
  const next = safeNextPath(searchParams.next);
  const error =
    searchParams.error === "forbidden"
      ? t("Tu cuenta no tiene acceso al panel. Pide que agreguen tu correo.", "Your account has no access to the dashboard. Ask to have your email added.")
      : searchParams.error === "invalid"
        ? t("Correo o contraseña incorrectos.", "Wrong email or password.")
        : searchParams.error === "config"
          ? t("El acceso no está configurado en este entorno.", "Sign-in is not configured in this environment.")
          : null;

  return (
    <div className="max-w-sm mx-auto">
      <div className="card">
        <h1 className="text-xl font-semibold tracking-tight text-accent900">{t("Panel del psicólogo", "Psychologist panel")}</h1>
        <p className="text-sm text-neutral-600 mt-1">
          {t("Entra con la cuenta que te dio el administrador.", "Sign in with the account your administrator gave you.")}
        </p>
        {!authConfigured() && (
          <p className="text-sm text-warning mt-3">{t("El acceso no está configurado en este entorno.", "Sign-in is not configured in this environment.")}</p>
        )}
        {error && <p role="alert" className="text-sm text-danger mt-3">{error}</p>}
        <form action="/api/auth/login" method="post" className="mt-4 space-y-3">
          <input type="hidden" name="next" value={next} />
          <label className="block text-sm">
            {t("Correo", "Email")}
            <input name="email" type="email" required autoComplete="email" className="input mt-1 w-full" />
          </label>
          <label className="block text-sm">
            {t("Contraseña", "Password")}
            <input name="password" type="password" required autoComplete="current-password" className="input mt-1 w-full" />
          </label>
          <button type="submit" className="btn-primary w-full justify-center">{t("Entrar", "Sign in")}</button>
        </form>
      </div>
    </div>
  );
}
