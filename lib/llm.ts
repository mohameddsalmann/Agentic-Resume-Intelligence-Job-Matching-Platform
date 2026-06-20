import OpenAI from "openai";

interface LLMProvider {
  name: string;
  apiKey: string;
  baseURL: string;
  model: string;
}

// Build a chain of provider+model pairs to try in order.
// Primary provider models first, then fallback provider models.
function getProviders(): LLMProvider[] {
  const providers: LLMProvider[] = [];

  // --- Primary provider (Groq) — multiple models as fallbacks ---
  const primaryKey = process.env.OPENAI_API_KEY;
  const primaryURL = process.env.OPENAI_BASE_URL;
  if (primaryKey && primaryURL) {
    // User-specified primary model first
    const primaryModels = (process.env.LLM_MODEL || "llama-3.3-70b-versatile")
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean);

    // Additional Groq fallback models (confirmed free, production)
    const groqFallbacks = [
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
    ];

    // Merge, dedupe, preserve order
    const seen = new Set<string>();
    for (const model of [...primaryModels, ...groqFallbacks]) {
      if (!seen.has(model)) {
        seen.add(model);
        providers.push({ name: `groq:${model}`, apiKey: primaryKey, baseURL: primaryURL, model });
      }
    }
  }

  // --- Fallback provider (OpenRouter) — multiple models ---
  const fallbackKey = process.env.FALLBACK_API_KEY;
  const fallbackURL = process.env.FALLBACK_BASE_URL;
  if (fallbackKey && fallbackURL) {
    const fallbackModels = (process.env.FALLBACK_MODEL || "meta-llama/llama-3.3-70b-instruct:free")
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean);

    // Additional OpenRouter free models (confirmed available with :free suffix)
    const openRouterFallbacks = [
      "meta-llama/llama-3.3-70b-instruct:free",
      "meta-llama/llama-3.2-3b-instruct:free",
      "openai/gpt-oss-120b:free",
      "openai/gpt-oss-20b:free",
    ];

    const seen = new Set<string>();
    for (const model of [...fallbackModels, ...openRouterFallbacks]) {
      if (!seen.has(model)) {
        seen.add(model);
        providers.push({ name: `openrouter:${model}`, apiKey: fallbackKey, baseURL: fallbackURL, model });
      }
    }
  }

  return providers;
}

export function isDemoMode(): boolean {
  return getProviders().length === 0;
}

// A dedicated embeddings provider, since Groq/OpenRouter chat models do not
// expose embeddings. Falls back to the primary chat provider's credentials.
export function getEmbeddingConfig(): { apiKey: string; baseURL: string; model: string } | null {
  const apiKey = process.env.EMBEDDING_API_KEY || process.env.OPENAI_API_KEY;
  const baseURL = process.env.EMBEDDING_BASE_URL || process.env.OPENAI_BASE_URL;
  if (!apiKey || !baseURL) return null;
  return {
    apiKey,
    baseURL,
    model: process.env.EMBEDDING_MODEL || "text-embedding-3-small",
  };
}

// Embeddings are "configured" only when an explicit embeddings endpoint is set.
// We require EMBEDDING_API_KEY + EMBEDDING_BASE_URL so we don't try (and fail)
// to call embeddings on a Groq/OpenRouter chat endpoint.
export function isEmbeddingConfigured(): boolean {
  return !!process.env.EMBEDDING_API_KEY && !!process.env.EMBEDDING_BASE_URL;
}

function getEmbeddingClient(): { client: OpenAI; model: string } | null {
  const cfg = getEmbeddingConfig();
  if (!cfg) return null;
  return { client: new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL }), model: cfg.model };
}

export function getLLM(): OpenAI {
  const providers = getProviders();
  if (providers.length === 0) {
    throw new Error("LLM not configured. Set OPENAI_API_KEY and OPENAI_BASE_URL in .env");
  }
  const p = providers[0];
  return new OpenAI({ apiKey: p.apiKey, baseURL: p.baseURL });
}

export function getModel(): string {
  const providers = getProviders();
  return providers[0]?.model || "llama-3.3-70b-versatile";
}

export async function callLLM({
  system,
  prompt,
  temperature = 0.2,
}: {
  system: string;
  prompt: string;
  temperature?: number;
}): Promise<{ content: string; raw: string }> {
  const providers = getProviders();
  if (providers.length === 0) {
    throw new Error("LLM not configured. Set OPENAI_API_KEY and OPENAI_BASE_URL in .env");
  }

  let lastError: Error | null = null;

  for (const provider of providers) {
    try {
      const client = new OpenAI({ apiKey: provider.apiKey, baseURL: provider.baseURL });
      const response = await client.chat.completions.create({
        model: provider.model,
        temperature,
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
      });
      const raw = response.choices[0]?.message?.content || "";
      if (raw) {
        return { content: raw, raw };
      }
      lastError = new Error(`${provider.name} returned empty content`);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      console.warn(`LLM provider "${provider.name}" failed: ${lastError.message}`);
    }
  }

  throw lastError || new Error("All LLM providers failed");
}

// Upstash index dimension — must match what was used at index creation time.
const VECTOR_DIM = parseInt(process.env.VECTOR_DIM || "1536", 10);

function truncateOrPad(vec: number[], dim: number): number[] {
  if (vec.length === dim) return vec;
  if (vec.length > dim) return vec.slice(0, dim);
  // pad with zeros if shorter (rare but safe)
  return [...vec, ...new Array(dim - vec.length).fill(0)];
}

export async function getEmbedding(text: string): Promise<number[]> {
  const embed = getEmbeddingClient();
  if (!embed) return [];
  try {
    const response = await embed.client.embeddings.create({
      model: embed.model,
      input: text.slice(0, 8000),
    });
    const raw = response.data[0]?.embedding || [];
    return raw.length > 0 ? truncateOrPad(raw, VECTOR_DIM) : [];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`Embedding failed (${embed.model}): ${message}`);
    return [];
  }
}

export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  const embed = getEmbeddingClient();
  if (!embed) return texts.map(() => []);
  try {
    const response = await embed.client.embeddings.create({
      model: embed.model,
      input: texts.map((t) => t.slice(0, 8000)),
    });
    return response.data.map((d) => truncateOrPad(d.embedding, VECTOR_DIM));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`Batch embedding failed (${embed.model}): ${message}`);
    return texts.map(() => []);
  }
}


