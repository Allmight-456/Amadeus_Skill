import { getDatabase } from "./db.js";
import { prepareEmbeddingModel } from "./embeddings.js";

getDatabase();
const model = await prepareEmbeddingModel(true);
const result = {
  storage: "ready",
  database: "SQLite + FTS5",
  embeddings: model.available ? "ready" : "deterministic fallback",
  model,
  replay: "seeded",
};
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
if (!model.available) {
  process.stdout.write(
    "The local model could not be cached. Amadeus remains runnable in deterministic and replay modes.\n",
  );
}
