import mammoth from "mammoth";

export async function extractTextFromDOCX(buffer: Buffer): Promise<string> {
  try {
    const result = await mammoth.extractRawText({ buffer });
    return (result.value || "").trim();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown DOCX parsing error";
    throw new Error(`DOCX parsing failed: ${message}. Please paste your resume text instead.`);
  }
}
