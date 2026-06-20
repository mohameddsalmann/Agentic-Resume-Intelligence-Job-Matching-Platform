import { extractText, getDocumentProxy } from "unpdf";

export async function extractTextFromPDF(buffer: Buffer): Promise<string> {
  try {
    // unpdf: serverless-optimized PDF text extraction (no canvas, no DOMMatrix)
    const data = new Uint8Array(buffer);
    const pdf = await getDocumentProxy(data);
    const { text } = await extractText(pdf, { mergePages: true });
    return (Array.isArray(text) ? text.join("\n") : text).trim();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown PDF parsing error";
    throw new Error(`PDF parsing failed: ${message}. Please paste your resume text instead.`);
  }
}
