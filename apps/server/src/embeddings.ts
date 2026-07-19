import { clamp, stableHash } from "./utils.js";

const MODEL_ID = "deterministic-hashed-trigrams";

export async function prepareEmbeddingModel(): Promise<{
  available: boolean;
  model: string;
  cacheDir: null;
  error?: string;
}> {
  return {
    available: false,
    model: MODEL_ID,
    cacheDir: null,
    error:
      "Transformer embeddings are not installed. FTS5, safe regex, and deterministic hashed retrieval remain available.",
  };
}

export async function embedText(
  text: string,
): Promise<{ vector: number[]; semantic: boolean }> {
  return { vector: hashEmbedding(text), semantic: false };
}

export function hashEmbedding(text: string, dimensions = 384): number[] {
  const vector = Array.from({ length: dimensions }, () => 0);
  const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
  for (let index = 0; index < normalized.length - 2; index += 1) {
    const gram = normalized.slice(index, index + 3);
    const digest = stableHash(gram);
    const bucket = Number.parseInt(digest.slice(0, 8), 16) % dimensions;
    const sign = Number.parseInt(digest.slice(8, 10), 16) % 2 === 0 ? 1 : -1;
    vector[bucket] = (vector[bucket] ?? 0) + sign;
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return norm === 0 ? vector : vector.map((value) => value / norm);
}

export function cosineSimilarity(left: number[], right: number[]): number {
  const length = Math.min(left.length, right.length);
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < length; index += 1) {
    const a = left[index] ?? 0;
    const b = right[index] ?? 0;
    dot += a * b;
    leftNorm += a * a;
    rightNorm += b * b;
  }
  if (leftNorm === 0 || rightNorm === 0) return 0;
  return clamp((dot / Math.sqrt(leftNorm * rightNorm) + 1) / 2);
}
