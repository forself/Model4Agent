// Model4Agent · MIT. Only used inside the verified 1.4 image packs.
// The 1.3 worker is frozen to preserve the hashes of existing downloads.
import * as ort from 'onnxruntime-web/wasm';

let files, active, session;
const progress = (percent, stage) => postMessage({percent, stage});
const clamp = (v, max) => Math.min(max, Math.max(0, v));

async function select(name) {
  if (active === name) return;
  if (session) await session.release();
  session = await ort.InferenceSession.create(new Uint8Array(await files[name].arrayBuffer()), {
    executionProviders:['wasm'], graphOptimizationLevel:'all'
  });
  active = name;
}

async function init(parts) {
  files = parts;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmBinary = await parts['runtime.wasm'].arrayBuffer();
  progress(60,'init');
  await select(Object.keys(parts).find(name => name.endsWith('.onnx')));
  progress(100,'init');
  postMessage({ready:true});
}

async function infer(rgb, width, height, channels, scale=1) {
  const input = new ort.Tensor('float32',rgb,[1,3,height,width]);
  const name = session.outputNames[0];
  const result = (await session.run({[session.inputNames[0]]:input},[name]))[name];
  const [batch,c,h,w] = result.dims;
  const border = channels === 3 ? 16 : 0;
  if (batch !== 1 || c !== channels || w !== (width-border)*scale || h !== (height-border)*scale ||
      !result.data.every(Number.isFinite)) throw Error('Invalid inference output');
  return result.data;
}

// Pixel-centred interpolation for both PP-Matting passes and original alpha.
function resample(data, w, h, width, height, stride=1) {
  const rx = w/width, ry = h/height;
  return (x,y,channel=0) => {
    const px = clamp((x+.5)*rx-.5, w-1), py = clamp((y+.5)*ry-.5, h-1);
    const left = Math.floor(px), top = Math.floor(py), fx = px-left, fy = py-top;
    const i = (top*w+left)*stride+channel;
    const j = left+1<w ? i+stride : i;
    const jump = top+1<h ? stride*w : 0;
    return (data[i]*(1-fx)+data[j]*fx)*(1-fy) + (data[i+jump]*(1-fx)+data[j+jump]*fx)*fy;
  };
}

async function remove({pixels,width,height}) {
  // PP-Matting takes RGB in [-1,1], both dimensions multiples of 32.
  // Cap the long side on extreme aspect ratios to bound WASM memory.
  const ratio = Math.min(1, 512/Math.min(width,height), 768/Math.max(width,height));
  const dim = n => Math.max(32, Math.floor(Math.round(n*ratio)/32)*32);
  const w = dim(width), h = dim(height), size = w*h;
  const rgb = new Float32Array(3*size);
  const sample = resample(pixels,width,height,w,h,4);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    for (let ch=0;ch<3;ch++) rgb[ch*size+y*w+x] = sample(x,y,ch)/127.5-1;
  }
  progress(15,'remove');
  const mask = await infer(rgb,w,h,1);
  progress(85,'remove');
  const alpha = resample(mask,w,h,width,height);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    pixels[(y*width+x)*4+3] *= clamp(alpha(x,y),1);
  }
  return {pixels,width,height};
}

// Swin-UNet accepts 48n+16 on each axis and consumes an 8px context
// on each side. Reflection can wrap many times, even on 1px-wide strips.
const block=144, overlap=12, stride=block-overlap;
const count = n => Math.max(1, Math.ceil((n-overlap)/stride));
const padded = n => 48*Math.ceil(n/48);
function reflect(i,n) {
  if (n===1) return 0;
  const period = 2*(n-1), j = Math.abs(i)%period;
  return Math.min(j,period-j);
}

async function enhance({task,level,scale,pixels,width,height}) {
  progress(2,task);
  await select(task === 'denoise' ? 'photo-noise'+level+'.onnx' : 'photo-scale'+scale+'x.onnx');
  progress(5,task);
  const w=width*scale, h=height*scale, out=new Uint8ClampedArray(w*h*4);
  const alpha = resample(pixels,width,height,w,h,4);
  const cols=count(width), rows=count(height);
  for (let ty=0;ty<rows;ty++) for (let tx=0;tx<cols;tx++) {
    const x0=tx*stride, y0=ty*stride;
    const tw=Math.min(block,width-x0), th=Math.min(block,height-y0);
    const iw=padded(tw)+16, ih=padded(th)+16, size=iw*ih;
    const rgb=new Float32Array(size*3);
    for (let y=0;y<ih;y++) {
      const row=reflect(y0+y-8,height)*width;
      for (let x=0;x<iw;x++) {
        const src=(row+reflect(x0+x-8,width))*4, dst=y*iw+x;
        for (let c=0;c<3;c++) rgb[c*size+dst]=pixels[src+c]/255;
      }
    }
    // Each scale, including 4x, has its own native ONNX model.
    const data=await infer(rgb,iw,ih,3,scale);
    const ow=(iw-16)*scale, area=ow*(ih-16)*scale;
    for (let y=0;y<th*scale;y++) for (let x=0;x<tw*scale;x++) {
      const u=x0*scale+x, v=y0*scale+y, dst=(v*w+u)*4;
      const mix=Math.min(1, tx ? (x+1)/(overlap*scale+1) : 1, ty ? (y+1)/(overlap*scale+1) : 1);
      for (let c=0;c<3;c++) out[dst+c]=data[c*area+y*ow+x]*255*mix+out[dst+c]*(1-mix);
      out[dst+3]=scale===1 ? pixels[dst+3] : alpha(u,v,3);
    }
    progress(5+Math.floor(94*(ty*cols+tx+1)/(cols*rows)),task);
  }
  return {pixels:out,width:w,height:h};
}

self.onmessage = async ({data}) => {
  try {
    if (data.parts) return await init(data.parts);
    const result=await (data.task === 'remove' ? remove(data) : enhance(data));
    progress(100,data.task);
    postMessage(result,[result.pixels.buffer]);
  } catch (error) { postMessage({error:String(error?.message || error)}); }
};
