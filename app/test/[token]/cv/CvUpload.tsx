"use client";
import { useRef, useState } from "react";
import { useT } from "@/components/LangProvider";
import { LIMITS } from "@/lib/spend/policy";

const MAX_MB = LIMITS.cvFileBytes / 1024 / 1024;

export default function CvUpload({ token, candidateName }: { token: string; candidateName: string }) {
  const { t } = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function choose(f: File | null) {
    setError(null);
    if (!f) return;
    if (f.type !== "application/pdf") { setError(t("El CV debe ser un archivo PDF.", "The CV must be a PDF file.")); return; }
    if (f.size > LIMITS.cvFileBytes) { setError(t(`El archivo es muy grande (máx. ${MAX_MB} MB).`, `The file is too large (max. ${MAX_MB} MB).`)); return; }
    setFile(f);
  }

  async function upload() {
    if (!file) return;
    setBusy(true); setError(null);
    try {
      const fd = new FormData();
      fd.append("cv", file);
      const res = await fetch(`/api/test/${token}/cv`, { method: "POST", body: fd });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || t("No se pudo subir el CV. Intenta de nuevo.", "We couldn't upload the CV. Please try again."));
      }
      setDone(true);
    } catch (e: any) { setError(e.message); setBusy(false); }
  }

  if (done) {
    return (
      <div className="card text-center py-12 max-w-lg mx-auto anim-pop">
        <div className="text-4xl mb-3">✓</div>
        <h2 className="text-xl font-bold">{t("¡Gracias, ", "Thank you, ")}{candidateName}!</h2>
        <p className="text-sm text-neutral-600 mt-2">{t("Tu CV se registró correctamente. Puedes cerrar esta ventana o continuar con las demás actividades.", "Your CV was registered successfully. You can close this window or continue with the other activities.")}</p>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto space-y-5">
      <div>
        <h2 className="text-xl font-bold">📄 {t("Sube tu CV", "Upload your CV")}</h2>
        <p className="text-sm text-neutral-600 mt-1">
          {t("Adjunta tu currículum en", "Attach your résumé in")} <b>PDF</b>. {t("Lo analizaremos junto con el resto de tu evaluación. Confidencial.", "We will analyze it along with the rest of your assessment. Confidential.")}
        </p>
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files?.[0] ?? null); }}
        onClick={() => inputRef.current?.click()}
        className={`card cursor-pointer text-center py-10 border-2 border-dashed transition ${drag ? "border-accent bg-accentSoft" : "border-line hover:border-accent"}`}>
        <input ref={inputRef} type="file" accept="application/pdf" className="hidden"
          onChange={(e) => choose(e.target.files?.[0] ?? null)} />
        {file ? (
          <div>
            <div className="text-3xl mb-2">📄</div>
            <div className="font-medium text-sm">{file.name}</div>
            <div className="text-xs text-neutral-500">{(file.size / 1024).toFixed(0)} {t("KB · clic para cambiar", "KB · click to change")}</div>
          </div>
        ) : (
          <div>
            <div className="text-3xl mb-2">⬆️</div>
            <div className="text-sm font-medium">{t("Arrastra tu PDF aquí o haz clic para elegirlo", "Drag your PDF here or click to choose it")}</div>
            <div className="text-xs text-neutral-500 mt-1">{t(`Solo PDF · máx. ${MAX_MB} MB`, `PDF only · max. ${MAX_MB} MB`)}</div>
          </div>
        )}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button className="btn-primary w-full" disabled={!file || busy} onClick={upload}>
        {busy ? t("Subiendo y analizando…", "Uploading and analyzing…") : t("Enviar CV", "Submit CV")}
      </button>
      {busy && <p className="text-xs text-neutral-500 text-center">{t("Esto puede tardar unos segundos mientras se procesa.", "This may take a few seconds while it is processed.")}</p>}
    </div>
  );
}
