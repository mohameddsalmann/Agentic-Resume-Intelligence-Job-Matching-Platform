import { loadAndChunkKnowledgeBase } from "@/lib/rag/seedKnowledgeBase";
import { getEmbeddings } from "@/lib/llm";
import { isVectorConfigured, getVectorIndex } from "@/lib/rag/vector";

async function seedRAG() {
  if (!isVectorConfigured()) {
    console.error("Upstash Vector not configured. Set UPSTASH_VECTOR_REST_URL and UPSTASH_VECTOR_REST_TOKEN in .env");
    process.exit(1);
  }

  console.log("Loading and chunking knowledge base...");
  const chunks = loadAndChunkKnowledgeBase();
  console.log(`Created ${chunks.length} chunks from ${new Set(chunks.map(c => c.metadata.source_file)).size} files`);

  console.log("Generating embeddings...");
  const texts = chunks.map(c => c.content);
  const embeddings = await getEmbeddings(texts);
  console.log(`Generated ${embeddings.length} embeddings`);

  console.log("Upserting to Upstash Vector...");
  const index = getVectorIndex();

  const batchSize = 100;
  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize);
    const batchEmbeddings = embeddings.slice(i, i + batchSize);

    await index.upsert(
      batch.map((chunk, j) => ({
        id: chunk.id,
        vector: batchEmbeddings[j],
        metadata: {
          ...chunk.metadata,
          content: chunk.content,
        },
      }))
    );
    console.log(`  Upserted batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(chunks.length / batchSize)}`);
  }

  console.log("Done! Knowledge base seeded to Upstash Vector.");
}

seedRAG().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
