import { NextResponse } from "next/server";
import { getProcess, saveAcBlueprint } from "@/lib/store";
import { generateAcBlueprint } from "@/lib/ac/ai";
import { sanitizeCustomization, hasCustomization } from "@/lib/ac/customize";
import { requireRecruiterApi } from "@/lib/auth/server";
import { LIMITS, processPromptText } from "@/lib/spend/policy";
import { readJsonCapped } from "@/lib/spend/server";

// Genera (o regenera) el ejercicio de Assessment Center calibrado al puesto/empresa.
// Body opcional: { customization: {...} } cuando el psicólogo eligió "Personalizar".
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const denied = await requireRecruiterApi();
  if (denied) return denied;
  const proc = await getProcess(params.id);
  if (!proc) return NextResponse.json({ error: "Proceso no encontrado" }, { status: 404 });
  const body = await readJsonCapped(req, LIMITS.acGenBodyBytes);
  if (!body.ok) return body.res;
  const customization = sanitizeCustomization((body.data as { customization?: unknown })?.customization);
  const { puesto, empresa } = processPromptText(proc);
  const blueprint = await generateAcBlueprint(
    puesto, empresa, proc.reference?.raw,
    hasCustomization(customization) ? customization : undefined
  );
  await saveAcBlueprint(proc.id, blueprint);
  return NextResponse.json(blueprint);
}

// Aprueba el blueprint (lo activa para los candidatos).
export async function PATCH(_req: Request, { params }: { params: { id: string } }) {
  const denied = await requireRecruiterApi();
  if (denied) return denied;
  const proc = await getProcess(params.id);
  if (!proc?.acBlueprint) return NextResponse.json({ error: "Sin ejercicio generado" }, { status: 404 });
  await saveAcBlueprint(proc.id, { ...proc.acBlueprint, approved: true });
  return NextResponse.json({ ok: true });
}
