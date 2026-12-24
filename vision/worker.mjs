// Model4Agent · MIT. This module runs only in the private worker in a pinned ZIP.
import * as ort from 'onnxruntime-web/wasm';

let kind, files, session, active;
const progress = (percent, stage) => postMessage({percent, stage});
const clamp = (n, max) => Math.min(max, Math.max(n, 0));

async function select(name) {
  if (name === active) return;
  if (session) await session.release();
  session = await ort.InferenceSession.create(new Uint8Array(await files[name].arrayBuffer()), {
    executionProviders: ['wasm'], graphOptimizationLevel: 'all'
  });
  active = name;
}

async function init(message) {
  kind = message.kind;
  files = message.parts;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmBinary = await files['runtime.wasm'].arrayBuffer();
  progress(60, 'init');
  await select(kind === 'enhance' ? 'scale2x.onnx' : kind + '.onnx');
  progress(100, 'init');
  postMessage({ready: true});
}

async function infer(rgb, width, height) {
  const name = session.outputNames[0];
  const input = new ort.Tensor('float32', rgb, [1, 3, height, width]);
  const result = await session.run({[session.inputNames[0]]: input}, [name]);
  return result[name];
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

async function remove({pixels, width, height}) {
  const portrait = kind === 'portrait';
  const ratio = Math.min(512 / Math.min(width, height), 768 / Math.max(width, height));
  const dim = n => portrait ? Math.max(32, Math.round(n * ratio / 32) * 32) : 320;
  const w = dim(width), h = dim(height), size = w*h;
  const rgb = new Float32Array(size*3);
  const ax = axis(width, w, 4), ay = axis(height, h, width*4);
  let max = 1;
  for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) {
    const i = y*w+x;
    for (let ch = 0; ch < 3; ++ch) {
      const v = sample(pixels, x, y, ax, ay, ch);
      rgb[i + size*ch] = v;
      max = Math.max(max, v);
    }
  }
  const mean = portrait ? [.5,.5,.5] : [.485,.456,.406];
  const std = portrait ? [.5,.5,.5] : [.229,.224,.225];
  for (let ch = 0; ch < 3; ++ch) for (let i = ch*size; i < (ch+1)*size; ++i) {
    rgb[i] = (rgb[i] / (portrait ? 255 : max) - mean[ch]) / std[ch];
  }
  progress(15, 'remove');
  const mask = (await infer(rgb, w, h)).data;
  if (mask.length !== size) throw Error('Unexpected mask shape');
  if (!portrait) {
    let min = Infinity, peak = -Infinity;
    for (const v of mask) { min = Math.min(v, min); peak = Math.max(v, peak); }
    if (peak - min > 1e-6) for (let i = 0; i < size; ++i) mask[i] = (mask[i]-min)/(peak-min);
  }
  progress(85, 'remove');
  const mx = axis(w, width), my = axis(h, height, w);
  for (let y = 0; y < height; ++y) for (let x = 0; x < width; ++x) {
    pixels[(y*width+x)*4+3] *= clamp(sample(mask, x, y, mx, my), 1);
  }
  return {pixels, width, height};
}

// CUnet consumes 28 context pixels per edge. UpCUnet consumes 18 and
// outputs twice the resolution. Neighbouring valid outputs overlap to blend
// the models' tile-dependent channel attention without a hard join.
const overlap = 12, block = 192;
const tileCount = n => Math.max(1, Math.ceil((n-overlap)/(block-overlap)));
const tiles = (w, h) => tileCount(w) * tileCount(h);
const round4 = n => Math.ceil(n/4)*4;

async function pass({pixels, width, height}, scale, step) {
  const halo = scale === 2 ? 18 : 28;
  const w = width*scale, h = height*scale, out = new Uint8ClampedArray(w*h*4);
  const ax = axis(width, w, 4), ay = axis(height, h, width*4);
  for (let ty = 0; ty < tileCount(height); ++ty) for (let tx = 0; tx < tileCount(width); ++tx) {
    const x0 = tx*(block-overlap), y0 = ty*(block-overlap);
    const tw = Math.min(block, width-x0), th = Math.min(block, height-y0);
    const iw = round4(tw) + halo*2, ih = round4(th) + halo*2, n = iw*ih;
    const rgb = new Float32Array(n*3);
    for (let y = 0; y < ih; ++y) {
      const row = clamp(y0+y-halo, height-1)*width;
      for (let x = 0; x < iw; ++x) {
        const src = (row+clamp(x0+x-halo, width-1))*4, dst = y*iw+x;
        rgb[dst] = pixels[src]/255;
        rgb[dst+n] = pixels[src+1]/255;
        rgb[dst+2*n] = pixels[src+2]/255;
      }
    }
    const {dims, data} = await infer(rgb, iw, ih);
    const oh = dims[2], ow = dims[3], area = ow*oh;
    if (ow !== round4(tw)*scale || oh !== round4(th)*scale) throw Error('Unexpected tile shape');
    for (let y = 0; y < th*scale; ++y) for (let x = 0; x < tw*scale; ++x) {
      const u = x0*scale+x, v = y0*scale+y, src = y*ow+x, dst = (v*w+u)*4;
      const mix = Math.min(1, tx ? (x+1)/(scale*overlap+1) : 1, ty ? (y+1)/(scale*overlap+1) : 1);
      for (let c = 0; c < 3; ++c) out[dst+c] = data[src+c*area]*255*mix + out[dst+c]*(1-mix);
      out[dst+3] = scale === 1 ? pixels[dst+3] : sample(pixels, u, v, ax, ay, 3);
    }
    step();
  }
  return {pixels: out, width: w, height: h};
}

async function enhance(image) {
  const {task, level, scale, width, height} = image;
  await select(task === 'denoise' ? 'noise' + level + '.onnx' : 'scale2x.onnx');
  const count = tiles(width, height) + (scale === 4 ? tiles(width*2, height*2) : 0);
  let done = 0;
  const step = () => progress(5 + Math.floor(94 * ++done/count), task);
  progress(5, task);
  const result = await pass(image, Math.min(scale, 2), step);
  return scale === 4 ? pass(result, 2, step) : result;
}

self.onmessage = async ({data}) => {
  try {
    if (data.parts) return await init(data);
    const result = await (kind === 'enhance' ? enhance(data) : remove(data));
    progress(100, data.task);
    postMessage(result, [result.pixels.buffer]);
  } catch (error) {
    postMessage({error: String(error?.message || error)});
  }
};
