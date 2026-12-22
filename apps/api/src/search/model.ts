/**
 * EmbeddingGemma turns text and pictures into numbers, so that things about the same subject end up
 * close to each other. Runs as a process of its own: it needs a lot of memory and would block the
 * server for seconds.
 *
 * No relative imports, see `Helper`.
 */
import { availableParallelism, constants, setPriority } from "node:os";
import {
  AutoConfig,
  AutoModel,
  AutoProcessor,
  env,
  type PreTrainedModel,
  type Processor,
  RawImage,
} from "@huggingface/transformers";

const MODEL = "onnx-community/embeddinggemma-2-ONNX";
/** Fixed, so that every installation runs exactly what was tested. */
const REVISION = "daa72c51243991dfcaf9f9137d2c573d8f7790c0";
/** As good as the default of 280 in our tests, and twice as fast. */
const IMAGE_TOKENS = 140;

type Input = { text: string } | { image: Uint8Array };
type Message = { load: true } | { inputs: Input[]; size: number };

const { MODEL_CACHE } = process.env;
if (MODEL_CACHE) env.cacheDir = MODEL_CACHE;
setPriority(constants.priority.PRIORITY_BELOW_NORMAL);

process.on("message", async (message: Message) => {
  try {
    const value = "load" in message ? await load().then(() => true) : await embed(message);
    process.send?.({ ok: true, value });
  } catch (error) {
    process.send?.({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
process.on("disconnect", () => process.exit());

let loaded: Promise<{ model: PreTrainedModel; processor: Processor }> | undefined;

function load() {
  loaded ??= start().catch((error) => {
    loaded = undefined;
    throw error;
  });
  return loaded;
}

/** Downloads about 300 MB the first time. */
async function start() {
  const config = await AutoConfig.from_pretrained(MODEL, { revision: REVISION });
  // Without this it would also load the part that listens.
  Object.assign(config, { audio_config: null });
  const model = await AutoModel.from_pretrained(MODEL, {
    revision: REVISION,
    config,
    dtype: "q4",
    device: "cpu",
    session_options: { intraOpNumThreads: Math.max(1, Math.min(4, availableParallelism() >> 1)) },
  });
  const processor = await AutoProcessor.from_pretrained(MODEL, { revision: REVISION });
  Object.assign(processor.image_processor ?? {}, { max_soft_tokens: IMAGE_TOKENS });
  return { model, processor };
}

async function embed({ inputs, size }: Extract<Message, { inputs: unknown }>) {
  const { model, processor } = await load();
  const vectors: number[][] = [];
  for (const input of inputs) {
    const prepared =
      "text" in input
        ? await processor([input.text])
        : await processor(null, await RawImage.fromBlob(new Blob([Buffer.from(input.image)])));
    const { sentence_embedding: output } = await model(prepared);
    vectors.push(shorten(output.data as Float32Array, size));
  }
  return vectors;
}

/** The model is trained so that the first numbers alone work nearly as well as all of them. */
function shorten(vector: Float32Array, size: number) {
  const start = [...vector.subarray(0, size)];
  const length = Math.hypot(...start);
  return start.map((value) => value / length);
}
