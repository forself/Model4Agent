// Model4Agent · MIT. Only used inside the verified BiRefNet Lite 512 pack.
// The 1.3 and 1.4 workers remain frozen to preserve existing ZIP signatures.
import * as ort from 'onnxruntime-web/wasm';

const side = 512, area = side * side;
const progress = (percent, stage) => postMessage({percent, stage});
const clamp = (n, max) => Math.min(max, Math.max(n, 0));
let session;

async function init(parts) {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmBinary = await parts['runtime.wasm'].arrayBuffer();
  progress(60, 'init');
  const model = new Uint8Array(await parts['birefnet-lite-512.onnx'].arrayBuffer());
  progress(70, 'init');
  session = await ort.InferenceSession.create(model, {
    executionProviders: ['wasm'], graphOptimizationLevel: 'all'
  });
  progress(100, 'init');
  postMessage({ready: true});
}

// Pixel-centre aligned bilinear coordinates. A one-pixel dimension is legal.
function axis(input, output, stride = 1) {
  const base = new Int32Array(output), next = new Int32Array(output), frac = new Float32Array(output);
  for (let i = 0; i < output; ++i) {
    const v = clamp((i + 0.5) * input / output - 0.5, input - 1);
    base[i] = Math.floor(v) * stride;
    next[i] = Math.min(Math.floor(v) + 1, input - 1) * stride;
    frac[i] = v - Math.floor(v);
  }
  return {base, next, frac};
}

function sample(data, x, y, ax, ay, ch = 0) {
  const l = ax.base[x] + ch, r = ax.next[x] + ch, t = ay.base[y], b = ay.next[y];
  const fx = ax.frac[x], fy = ay.frac[y];
  return (data[t+l] * (1-fx) + data[t+r] * fx) * (1-fy) +
         (data[b+l] * (1-fx) + data[b+r] * fx) * fy;
}

function preprocess(pixels, width, height) {
  const rgb = new Float32Array(area * 3);
  const ax = axis(width, side, 4), ay = axis(height, side, width * 4);
  const mean = [.485, .456, .406], std = [.229, .224, .225];
  for (let ch = 0; ch < 3; ++ch) {
    for (let y = 0; y < side; ++y) for (let x = 0; x < side; ++x) {
      const v = Math.fround(sample(pixels, x, y, ax, ay, ch));
      rgb[ch * area + y * side + x] = (v / 255 - mean[ch]) / std[ch];
    }
  }
  return new ort.Tensor('float32', rgb, [1, 3, side, side]);
}

async function remove({pixels, width, height}) {
  const input = preprocess(pixels, width, height);
  const name = session.outputNames[0];
  let output;
  try {
    progress(15, 'remove');
    output = (await session.run({[session.inputNames[0]]: input}, [name]))[name];
    if (output.type !== 'float32' || output.dims.join(',') !== '1,1,512,512') {
      throw Error('Unexpected BiRefNet mask shape');
    }
    const mask = output.data;
    // Convert logits before resampling and preserve any original transparency.
    for (let i = 0; i < area; ++i) {
      if (!Number.isFinite(mask[i])) throw Error('Invalid inference output');
      mask[i] = 1 / (1 + Math.exp(-mask[i]));
    }
    progress(85, 'remove');
    const mx = axis(side, width), my = axis(side, height, side);
    for (let y = 0; y < height; ++y) for (let x = 0; x < width; ++x) {
      pixels[(y * width + x) * 4 + 3] *= clamp(sample(mask, x, y, mx, my), 1);
    }
  } finally {
    input.dispose();
    output?.dispose();
  }
  progress(100, 'remove');
  postMessage({pixels, width, height}, [pixels.buffer]);
}

self.onmessage = async ({data}) => {
  try {
    if (data.parts) return await init(data.parts);
    await remove(data);
  } catch (error) {
    postMessage({error: String(error?.message || error)});
  }
};
