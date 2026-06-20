import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { AnalysisResponse } from "@/lib/schemas/analysis";

export async function generateATSPdf(response: AnalysisResponse): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const page = pdfDoc.addPage([612, 792]);
  const { width, height } = page.getSize();
  const margin = 50;
  let y = height - margin;

  const profile = response.candidate_profile;
  const ats = response.ats_resume;

  // Name
  page.drawText(profile?.name?.value || "Candidate", { x: margin, y, size: 18, font: boldFont, color: rgb(0, 0, 0) });
  y -= 24;

  // Contact line
  const contactParts = [
    profile?.email?.value,
    profile?.phone?.value,
    profile?.location?.value,
  ].filter(Boolean);
  if (contactParts.length > 0) {
    page.drawText(contactParts.join(" | "), { x: margin, y, size: 10, font, color: rgb(0.3, 0.3, 0.3) });
    y -= 16;
  }

  const linkParts = [profile?.linkedin?.value, profile?.github?.value, profile?.portfolio?.value].filter(Boolean);
  if (linkParts.length > 0) {
    page.drawText(linkParts.join(" | "), { x: margin, y, size: 10, font, color: rgb(0.2, 0.4, 0.8) });
    y -= 20;
  }

  // Summary
  y -= 10;
  page.drawText("PROFESSIONAL SUMMARY", { x: margin, y, size: 11, font: boldFont, color: rgb(0, 0, 0) });
  y -= 16;
  const summary = ats?.improved_summary || "";
  const summaryLines = wrapText(summary, 85, font, 10);
  for (const line of summaryLines) {
    page.drawText(line, { x: margin, y, size: 10, font, color: rgb(0.2, 0.2, 0.2) });
    y -= 14;
  }

  // Skills
  y -= 10;
  page.drawText("SKILLS", { x: margin, y, size: 11, font: boldFont, color: rgb(0, 0, 0) });
  y -= 16;
  const skills = (profile?.skills?.value || []).join(", ");
  const skillLines = wrapText(skills, 90, font, 10);
  for (const line of skillLines) {
    page.drawText(line, { x: margin, y, size: 10, font, color: rgb(0.2, 0.2, 0.2) });
    y -= 14;
  }

  // Experience
  y -= 10;
  page.drawText("EXPERIENCE", { x: margin, y, size: 11, font: boldFont, color: rgb(0, 0, 0) });
  y -= 16;
  for (const exp of profile?.experience || []) {
    if (y < 100) break;
    page.drawText(`${exp.title} — ${exp.company}`, { x: margin, y, size: 10, font: boldFont, color: rgb(0, 0, 0) });
    y -= 14;
    if (exp.start_date || exp.end_date) {
      page.drawText(`${exp.start_date || ""} - ${exp.end_date || "Present"}`, { x: margin, y, size: 9, font, color: rgb(0.4, 0.4, 0.4) });
      y -= 12;
    }
    for (const achievement of exp.achievements || []) {
      if (y < 100) break;
      const lines = wrapText(`• ${achievement}`, 85, font, 10);
      for (const line of lines) {
        page.drawText(line, { x: margin + 10, y, size: 10, font, color: rgb(0.2, 0.2, 0.2) });
        y -= 13;
      }
    }
    y -= 6;
  }

  // Education
  if (y > 100) {
    y -= 10;
    page.drawText("EDUCATION", { x: margin, y, size: 11, font: boldFont, color: rgb(0, 0, 0) });
    y -= 16;
    for (const edu of profile?.education || []) {
      if (y < 80) break;
      page.drawText(`${edu.degree}${edu.field ? `, ${edu.field}` : ""} — ${edu.institution}`, { x: margin, y, size: 10, font, color: rgb(0.2, 0.2, 0.2) });
      y -= 14;
    }
  }

  // Projects
  if (y > 100) {
    y -= 10;
    page.drawText("PROJECTS", { x: margin, y, size: 11, font: boldFont, color: rgb(0, 0, 0) });
    y -= 16;
    for (const proj of profile?.projects || []) {
      if (y < 80) break;
      page.drawText(proj.name, { x: margin, y, size: 10, font: boldFont, color: rgb(0, 0, 0) });
      y -= 13;
      const lines = wrapText(proj.description, 85, font, 10);
      for (const line of lines) {
        page.drawText(line, { x: margin + 10, y, size: 10, font, color: rgb(0.2, 0.2, 0.2) });
        y -= 13;
      }
    }
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

function wrapText(text: string, maxChars: number, font: any, size: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if ((current + " " + word).trim().length > maxChars) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = (current + " " + word).trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function downloadJSON(data: any, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadPDF(response: AnalysisResponse) {
  const blob = await generateATSPdf(response);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ats-resume-${Date.now()}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
