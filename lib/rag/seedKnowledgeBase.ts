import fs from "fs";
import path from "path";

const KB_DIR = path.join(process.cwd(), "knowledge_base");
const CHUNK_SIZE = 500;
const CHUNK_OVERLAP = 50;

interface Chunk {
  id: string;
  content: string;
  metadata: {
    source_file: string;
    chunk_index: number;
  };
}

export function loadAndChunkKnowledgeBase(): Chunk[] {
  const files = fs.readdirSync(KB_DIR).filter((f) => f.endsWith(".md"));
  const allChunks: Chunk[] = [];

  for (const file of files) {
    const filePath = path.join(KB_DIR, file);
    const text = fs.readFileSync(filePath, "utf-8");
    const chunks = chunkText(text, CHUNK_SIZE, CHUNK_OVERLAP);

    chunks.forEach((content, i) => {
      allChunks.push({
        id: `${file}-${i}`,
        content,
        metadata: {
          source_file: file,
          chunk_index: i,
        },
      });
    });
  }

  return allChunks;
}

function chunkText(text: string, size: number, overlap: number): string[] {
  const chunks: string[] = [];
  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + size, text.length);
    let chunk = text.slice(start, end);

    // Try to break at a newline or sentence boundary
    if (end < text.length) {
      const lastNewline = chunk.lastIndexOf("\n");
      if (lastNewline > size * 0.5) {
        chunk = chunk.slice(0, lastNewline);
      }
    }

    chunks.push(chunk.trim());
    start += chunk.length - overlap;
    if (start < 0) start = 0;
  }

  return chunks.filter((c) => c.length > 0);
}
