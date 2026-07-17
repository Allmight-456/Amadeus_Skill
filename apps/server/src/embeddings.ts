import { MODEL_CACHE_DIR } from "./config.js";
import { clamp, stableHash } from "./utils.js";

const MODEL_ID = "onnx-community/all-MiniLM-L6-v2-ONNX";
const MODEL_REVISION = "aff7a1dc4e8a1ea593e6ea21e95c22ef0a25966f";

type Extractor = (
  text: string | string[],
  options: { pooling: "mean"; normalize: boolean },
) => Promise<{ tolist(): number[][] }>;

let extractor: Extractor | null | undefined;

export async function prepareEmbeddingModel(
  allowDownload: boolean,
): Promise<{ available: boolean; model: string; cacheDir: string; error?: string }> {
  if (extractor) {
    return { available: true, model: MODEL_ID, cacheDir: MODEL_CACHE_DIR };
  }
  if (extractor === null && !allowDownload) {
    return {
      available: false,
      model: MODEL_ID,
      cacheDir: MODEL_CACHE_DIR,
      error: "Local embedding model is not cached.",
    };
  }
  try {
    const transformers = await import("@huggingface/transformers");
    transformers.env.cacheDir = MODEL_CACHE_DIR;
    const pipeline = await transformers.pipeline(
      "feature-extraction",
      MODEL_ID,
      {
        revision: MODEL_REVISION,
        dtype: "q4",
        local_files_only: !allowDownload,
      } as never,
    );
    extractor = pipeline as unknown as Extractor;
    await extractor("Amadeus model readiness probe", {
      pooling: "mean",
      normalize: true,
    });
    return { available: true, model: MODEL_ID, cacheDir: MODEL_CACHE_DIR };
  } catch (error) {
    extractor = null;
    return {
      available: false,
      model: MODEL_ID,
      cacheDir: MODEL_CACHE_DIR,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function embedText(
  text: string,
  allowDownload = false,
): Promise<{ vector: number[]; semantic: boolean }> {
  const state = await prepareEmbeddingModel(allowDownload);
  if (state.available && extractor) {
    try {
      const output = await extractor(text, { pooling: "mean", normalize: true });
      return {
        vector: output.tolist()[0] ?? hashEmbedding(text),
        semantic: true,
      };
    } catch {
      extractor = null;
    }
  }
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
