// Disposable classic worker. All three binary inputs come from a verified local ZIP.
// The ONNX WebAssembly JS glue is bundled, including for file:// entry points.
import * as ort from 'onnxruntime-web/wasm';
import { Tokenizer } from '@huggingface/tokenizers';

let session, tokenizer, operation, busy = false;

async function init({ model, wasm, tokenizer: vocabulary }) {
  if (session) throw Error('Already loaded');
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmBinary = await wasm.arrayBuffer();
  tokenizer = new Tokenizer(JSON.parse(await vocabulary.text()), {});
  session = await ort.InferenceSession.create(new Uint8Array(await model.arrayBuffer()), {
    executionProviders: ['wasm'], graphOptimizationLevel: 'all',
  });
  operation = session.outputNames.includes('logits') ? 'rank' : 'embed';
  if (operation === 'embed' && !session.outputNames.includes('last_hidden_state')) {
    throw Error('Unexpected output');
  }
}

// Both pinned tokenizers use the XLM-R template. Truncate content before adding
// the final delimiter, and always leave room for the passage in a pair.
function encode(text, maxTokens) {
  if (typeof text !== 'string' || !text.trim()) throw Error('Missing text');
  return tokenizer.encode(text.slice(0, 8192), { add_special_tokens: false }).ids.slice(0, maxTokens);
}

function meanPool({ dims, data }) {
  if (dims.length !== 3 || dims[0] !== 1 || dims[2] !== 384) throw Error('Invalid shape');
  const vector = Array(dims[2]).fill(0);
  // No padding, so every position contributes. Normalizing cancels the mean divisor.
  for (let i = 0; i < data.length; i++) vector[i % vector.length] += data[i];
  const norm = Math.hypot(...vector);
  if (!Number.isFinite(norm) || !norm) throw Error('Invalid vector');
  return vector.map(x => x / norm);
}

async function evaluate(ids) {
  const feed = {};
  for (const name of session.inputNames) {
    const values = name === 'input_ids' ? ids : Array(ids.length).fill(name === 'attention_mask' ? 1 : 0);
    feed[name] = new ort.Tensor('int64', BigInt64Array.from(values, BigInt), [1, ids.length]);
  }
  const outputs = await session.run(feed);
  try {
    if (operation === 'embed') return meanPool(outputs.last_hidden_state);
    const score = outputs.logits.data[0];
    if (!Number.isFinite(score)) throw Error('Invalid score');
    return score;
  } finally {
    for (const tensor of [...Object.values(feed), ...Object.values(outputs)]) tensor.dispose();
  }
}

async function infer({ type, query, texts }) {
  if (!session || type !== operation || !Array.isArray(texts) || texts.length > 128) {
    throw Error('Invalid request');
  }
  const prefix = type === 'rank' ? [0, ...encode(query, 126), 2, 2] : [0];
  const room = (type === 'rank' ? 512 : 128) - prefix.length - 1;
  const result = [];
  // One at a time bounds peak memory and prevents batch padding from changing
  // dynamic quantization scales and thus the score of a previously seen passage.
  for (const text of texts) result.push(await evaluate([...prefix, ...encode(text, room), 2]));
  return result;
}

self.onmessage = async ({ data }) => {
  if (busy) return self.postMessage({ type: 'error' });
  busy = true;
  try {
    if (data.type === 'load') {
      await init(data);
      self.postMessage({ type: 'ready' });
    } else {
      self.postMessage({ type: 'done', result: await infer(data) });
    }
  } catch {
    // Never echo document text, questions or runtime details into the UI.
    self.postMessage({ type: 'error' });
  } finally {
    busy = false;
  }
};
