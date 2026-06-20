// Plain ESM seed script — no TypeScript transpilation needed, very low memory.
import { readFileSync, readdirSync, statSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

// Load .env manually
function loadEnv() {
  try {
    const env = readFileSync(join(ROOT, ".env"), "utf8");
    for (const line of env.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // .env not found — rely on existing env vars
  }
}
loadEnv();

const UPSTASH_URL = process.env.UPSTASH_VECTOR_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_VECTOR_REST_TOKEN;
const EMBED_KEY = process.env.EMBEDDING_API_KEY;
const EMBED_URL = process.env.EMBEDDING_BASE_URL;
const EMBED_MODEL = process.env.EMBEDDING_MODEL || "gemini-embedding-001";
const VECTOR_DIM = parseInt(process.env.VECTOR_DIM || "1536", 10);

if (!UPSTASH_URL || !UPSTASH_TOKEN) {
  console.error("ERROR: UPSTASH_VECTOR_REST_URL and UPSTASH_VECTOR_REST_TOKEN must be set in .env");
  process.exit(1);
}
if (!EMBED_KEY || !EMBED_URL) {
  console.error("ERROR: EMBEDDING_API_KEY and EMBEDDING_BASE_URL must be set in .env");
  process.exit(1);
}

const KB_DIR = join(ROOT, "knowledge_base");
const CHUNK_SIZE = 500;
const CHUNK_OVERLAP = 50;

function chunkText(text) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + CHUNK_SIZE, text.length);
    let chunk = text.slice(start, end);
    if (end < text.length) {
      const lastNL = chunk.lastIndexOf("\n");
      if (lastNL > CHUNK_SIZE * 0.5) chunk = chunk.slice(0, lastNL);
    }
    chunk = chunk.trim();
    if (chunk.length > 0) chunks.push(chunk);
    start += chunk.length - CHUNK_OVERLAP;
    if (start < 0) start = 0;
  }
  return chunks;
}

function loadChunks() {
  const files = readdirSync(KB_DIR).filter(f => f.endsWith(".md"));
  const chunks = [];
  for (const file of files) {
    const text = readFileSync(join(KB_DIR, file), "utf8");
    const parts = chunkText(text);
    parts.forEach((content, i) => {
      chunks.push({ id: `${file}-${i}`, content, source_file: file, chunk_index: i });
    });
  }
  return chunks;
}

function truncateOrPad(vec) {
  if (vec.length === VECTOR_DIM) return vec;
  if (vec.length > VECTOR_DIM) return vec.slice(0, VECTOR_DIM);
  return [...vec, ...new Array(VECTOR_DIM - vec.length).fill(0)];
}

async function embed(texts) {
  const url = new URL("/embeddings", EMBED_URL.endsWith("/") ? EMBED_URL : EMBED_URL + "/");
  const resp = await fetch(url.toString(), {
    method: "POST",
    headers: { "Authorization": `Bearer ${EMBED_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: EMBED_MODEL, input: texts }),
  });
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`Embedding API ${resp.status}: ${txt.slice(0, 200)}`);
  }
  const json = await resp.json();
  return json.data.map(d => truncateOrPad(d.embedding));
}

async function upsertBatch(batch) {
  const url = `${UPSTASH_URL}/upsert`;
  const vectors = batch.map(item => ({
    id: item.id,
    vector: item.vector,
    metadata: { source_file: item.source_file, chunk_index: String(item.chunk_index), content: item.content },
  }));
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Authorization": `Bearer ${UPSTASH_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(vectors),
  });
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`Upstash upsert ${resp.status}: ${txt.slice(0, 200)}`);
  }
}

async function main() {
  console.log("Loading and chunking knowledge base...");
  const chunks = loadChunks();
  console.log(`  ${chunks.length} chunks from ${new Set(chunks.map(c => c.source_file)).size} files`);
  console.log(`  Embedding model: ${EMBED_MODEL}  Vector dim: ${VECTOR_DIM}`);

  const EMBED_BATCH = 10;
  const vectors = [];
  for (let i = 0; i < chunks.length; i += EMBED_BATCH) {
    const batch = chunks.slice(i, i + EMBED_BATCH);
    const embs = await embed(batch.map(c => c.content));
    batch.forEach((c, j) => vectors.push({ ...c, vector: embs[j] }));
    process.stdout.write(`  Embedded ${Math.min(i + EMBED_BATCH, chunks.length)}/${chunks.length}\r`);
  }
  console.log("\nUpserting to Upstash...");

  const UPSERT_BATCH = 50;
  for (let i = 0; i < vectors.length; i += UPSERT_BATCH) {
    await upsertBatch(vectors.slice(i, i + UPSERT_BATCH));
    console.log(`  Upserted ${Math.min(i + UPSERT_BATCH, vectors.length)}/${vectors.length}`);
  }

  console.log("Done! Knowledge base seeded successfully.");
}

main().catch(err => { console.error("Seed failed:", err.message); process.exit(1); });
