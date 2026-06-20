import { NextRequest, NextResponse } from "next/server";
import { extractTextFromPDF } from "@/lib/parsers/pdf";
import { extractTextFromDOCX } from "@/lib/parsers/docx";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { error: "No file provided. Please upload a PDF or DOCX file, or paste your resume text instead." },
        { status: 400 }
      );
    }

    const filename = file.name.toLowerCase();
    const buffer = Buffer.from(await file.arrayBuffer());

    // Optional: store in Vercel Blob if configured
    let blobUrl: string | undefined;
    try {
      if (process.env.BLOB_READ_WRITE_TOKEN) {
        const { put } = await import("@vercel/blob");
        const blob = await put(`resumes/${Date.now()}-${filename}`, buffer, {
          access: "public",
        });
        blobUrl = blob.url;
      }
    } catch {
      // Blob upload is optional; continue with text extraction
    }

    let text = "";
    if (filename.endsWith(".pdf")) {
      text = await extractTextFromPDF(buffer);
    } else if (filename.endsWith(".docx")) {
      text = await extractTextFromDOCX(buffer);
    } else if (filename.endsWith(".txt")) {
      text = buffer.toString("utf-8").trim();
    } else {
      return NextResponse.json(
        {
          error: "Unsupported file format. Please upload a PDF, DOCX, or TXT file, or paste your resume text instead.",
        },
        { status: 400 }
      );
    }

    if (!text || text.trim().length < 10) {
      return NextResponse.json(
        {
          error: "Could not extract enough text from the file. Please paste your resume text instead.",
          text: "",
          blobUrl,
          filename: file.name,
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ text, blobUrl, filename: file.name });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `${message}. Please paste your resume text instead.` },
      { status: 500 }
    );
  }
}
