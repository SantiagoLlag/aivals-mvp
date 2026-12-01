// Extracción de texto del CV (PDF) en el servidor, con unpdf (apto para serverless).
import { extractText, getDocumentProxy } from "unpdf";

// Un CV real tiene pocas páginas; un PDF de cientos solo sirve para gastar CPU del servidor.
export class CvTooManyPagesError extends Error {
  constructor(public pages: number) {
    super(`PDF con ${pages} páginas`);
  }
}

export async function extractCvText(bytes: Uint8Array, maxPages = Infinity): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  if (pdf.numPages > maxPages) throw new CvTooManyPagesError(pdf.numPages);
  const { text } = await extractText(pdf, { mergePages: true });
  const out = Array.isArray(text) ? text.join("\n") : (text ?? "");
  return out
    .replace(/ /g, " ") // nbsp -> espacio normal
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
