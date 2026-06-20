import { getEmbedding } from "@/lib/llm";
import { isVectorConfigured, getVectorIndex } from "./vector";
import type { RAGEvidence } from "@/lib/schemas/analysis";

export async function retrieveEvidence(
  query: string,
  topK: number = 5
): Promise<RAGEvidence[]> {
  if (!isVectorConfigured()) {
    return [];
  }

  try {
    const queryEmbedding = await getEmbedding(query);
    // If the embedding provider doesn't support embeddings (e.g. Groq/OpenRouter),
    // getEmbedding() returns []. Do not query with an empty vector.
    if (queryEmbedding.length === 0) {
      return [];
    }

    const index = getVectorIndex();
    const results = await index.query({
      vector: queryEmbedding,
      topK,
      includeMetadata: true,
    });

    return (results || []).map((r: any) => ({
      content: r.metadata?.content || "",
      metadata: r.metadata || {},
      score: r.score,
      source_file: r.metadata?.source_file || r.metadata?.filename || "unknown",
    }));
  } catch (error) {
    console.error("RAG retrieval error:", error);
    return [];
  }
}

export async function retrieveMultipleQueries(
  queries: string[],
  topKPerQuery: number = 3
): Promise<RAGEvidence[]> {
  if (!isVectorConfigured()) {
    return [];
  }

  const allResults: RAGEvidence[] = [];
  const seenContent = new Set<string>();

  for (const query of queries) {
    const results = await retrieveEvidence(query, topKPerQuery);
    for (const r of results) {
      if (!seenContent.has(r.content)) {
        seenContent.add(r.content);
        allResults.push(r);
      }
    }
  }

  return allResults.slice(0, 10);
}

