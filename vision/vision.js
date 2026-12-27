// Model4Agent Vision · MIT. The build refreshes only the pins between the two markers.
(() => {
  'use strict';
  const pins = /* BEGIN PACKS */[
  {
    "id": "modnet",
    "kind": "portrait",
    "name": "MODNet INT8",
    "license": "Apache-2.0",
    "archive": "Model4Agent-modnet-1.3.0.zip",
    "url": "https://github.com/forself/Model4Agent/releases/download/v1.3.0/Model4Agent-modnet-1.3.0.zip",
    "bytes": 21993395,
    "sha256": "e2585a7bfef7c4a6015390a8cec23de4d0c944313718c3c2ec3da6bfc217e1d0",
    "regions": {
      "worker.js": [
        39,
        79960
      ],
      "runtime.wasm": [
        80002,
        14928854
      ],
      "portrait.onnx": [
        14928897,
        21561085
      ]
    }
  },
  {
    "id": "u2netp",
    "kind": "object",
    "name": "U²-NetP",
    "license": "Apache-2.0",
    "archive": "Model4Agent-u2netp-1.3.0.zip",
    "url": "https://github.com/forself/Model4Agent/releases/download/v1.3.0/Model4Agent-u2netp-1.3.0.zip",
    "bytes": 19936019,
    "sha256": "d27ce66ecdc63869fac7e288c4f0a803b9a1e5e64abc1d93fe12943126642238",
    "regions": {
      "worker.js": [
        39,
        79960
      ],
      "runtime.wasm": [
        80002,
        14928854
      ],
      "object.onnx": [
        14928895,
        19503756
      ]
    }
  },
  {
    "id": "waifu2x",
    "kind": "enhance",
    "name": "waifu2x CUnet",
    "license": "MIT",
    "archive": "Model4Agent-waifu2x-1.3.0.zip",
    "url": "https://github.com/forself/Model4Agent/releases/download/v1.3.0/Model4Agent-waifu2x-1.3.0.zip",
    "bytes": 36060521,
    "sha256": "732bf9e3630bfb9efd454fbf595feb1b6894bd751dc8a5546c53b548120cebe2",
    "regions": {
      "worker.js": [
        39,
        79960
      ],
      "runtime.wasm": [
        80002,
        14928854
      ],
      "scale2x.onnx": [
        14928896,
        20107487
      ],
      "noise1.onnx": [
        20107528,
        25280698
      ],
      "noise2.onnx": [
        25280739,
        30453909
      ],
      "noise3.onnx": [
        30453950,
        35627120
      ]
    }
  },
  {
    "id": "ppmatting-v2",
    "kind": "portrait",
    "name": "PP-MattingV2",
    "license": "Apache-2.0",
    "archive": "Model4Agent-ppmatting-v2-1.4.0.zip",
    "url": "https://github.com/forself/Model4Agent/releases/download/v1.4.0/Model4Agent-ppmatting-v2-1.4.0.zip",
    "bytes": 51203079,
    "sha256": "a883c6dd2d86f1ede74caf3e4fcfa2a8fda0b32c520098a917a40f5325d59d33",
    "regions": {
      "worker.js": [
        39,
        79379
      ],
      "runtime.wasm": [
        79421,
        14928273
      ],
      "ppmatting_v2.onnx": [
        14928320,
        50744788
      ]
    }
  },
  {
    "id": "ppmatting",
    "kind": "portrait",
    "name": "PP-Matting",
    "license": "Apache-2.0",
    "archive": "Model4Agent-ppmatting-1.4.0.zip",
    "url": "https://github.com/forself/Model4Agent/releases/download/v1.4.0/Model4Agent-ppmatting-1.4.0.zip",
    "bytes": 113722006,
    "sha256": "b60dc5c45bbff93c6f1aff56efeefe52a0adcff50ff5f85fe6d638b77e579de7",
    "regions": {
      "worker.js": [
        39,
        79379
      ],
      "runtime.wasm": [
        79421,
        14928273
      ],
      "ppmatting_v1.onnx": [
        14928320,
        113263720
      ]
    }
  },
  {
    "id": "swin-photo",
    "kind": "enhance",
    "name": "Swin-UNet Photo",
    "license": "MIT",
    "archive": "Model4Agent-swin-photo-1.4.0.zip",
    "url": "https://github.com/forself/Model4Agent/releases/download/v1.4.0/Model4Agent-swin-photo-1.4.0.zip",
    "bytes": 109917630,
    "sha256": "842ae4d34b52f635e8e9493b27e25cae7e98c806418120f72f28adde4f46ea27",
    "regions": {
      "worker.js": [
        39,
        79379
      ],
      "runtime.wasm": [
        79421,
        14928273
      ],
      "photo-scale2x.onnx": [
        14928321,
        33834256
      ],
      "photo-scale4x.onnx": [
        33834304,
        52739828
      ],
      "photo-noise1.onnx": [
        52739875,
        71645810
      ],
      "photo-noise2.onnx": [
        71645857,
        90551792
      ],
      "photo-noise3.onnx": [
        90551839,
        109457774
      ]
    }
  },
  {
    "id": "birefnet-lite-512",
    "kind": "object",
    "name": "BiRefNet Lite 512",
    "license": "MIT",
    "archive": "Model4Agent-birefnet-lite-512-1.5.0.zip",
    "url": "https://github.com/forself/Model4Agent/releases/download/v1.5.0/Model4Agent-birefnet-lite-512-1.5.0.zip",
    "bytes": 109592836,
    "sha256": "523a4427073a2b5f07469c46e8c4c095f283d92d9f537b93499609e90ad71719",
    "regions": {
      "worker.js": [
        39,
        78446
      ],
      "runtime.wasm": [
        78488,
        14927340
      ],
      "birefnet-lite-512.onnx": [
        14927392,
        109130403
      ]
    }
  }
]/* END PACKS */;
  const catalog = Object.freeze(pins.map(({regions, ...entry}) => Object.freeze(entry)));
  // The optional GPU worker uses the same authenticated weight regions as the CPU.
  const gpuPin = /* BEGIN GPU */{"hashes":["4a0bb0061ac61d12b3ce0fa5ea7388af7fc828c12e66acc492f5fbc94a2aac64","ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec"],"integrity":"sha256-vi7lx7rbbt5+ELiIRf6UvB+TBht1LPi/zqdUJS/ToCc="}/* END GPU */;
  // Direct SDK users may load vision.js from a nested page. Image4Agent bundles
  // the client in assets/studio.js, keeping vision/ at the application root.
  const scriptURL = globalThis.document?.currentScript?.src;
  const localSDK = scriptURL && /\/vision\/vision\.js$/.test(new URL(scriptURL).pathname);
  const cancelled = () => new DOMException('Cancelled', 'AbortError');
  const gpuReason = Symbol('gpuReason');
  const gpuError = reason => Object.assign(Error('WebGPU unavailable'),{[gpuReason]:reason});
  let engine, source, current, backend = null, pending, exchange, acceleration, fallback = '';
  let resourceRetried = false;

  function stopWorker() {
    const idle = engine;
    engine = null;
    backend = null;
    idle?.terminate();
    exchange?.reject(cancelled());
  }

  function unload() {
    const job = pending;
    pending = null;
    job?.abort();
    job?.cancelResource?.();
    stopWorker();
    current = source = null;
    fallback = '';
    resourceRetried = false;
  }

  function active(job) {
    if (pending !== job) throw cancelled();
  }

  async function request({onProgress, signal}, fn) {
    if (pending) throw Error('Vision engine busy');
    if (signal?.aborted) throw cancelled();
    let abort, last = 0;
    const aborted = new Promise((_,reject) => { abort = () => reject(cancelled()); });
    const job = pending = {abort, progress(percent, stage) {
      active(job);
      last = Math.max(last, percent);
      try { onProgress?.(last, stage); }
      catch (error) { job.callbackFailed = true; throw error; }
      active(job);
    }};
    signal?.addEventListener('abort', unload, {once:true});
    try { return await Promise.race([aborted,fn(job)]); }
    finally {
      signal?.removeEventListener('abort', unload);
      if (pending === job) pending = null;
    }
  }

  async function uncompress(encoded, index) {
    const zipped = Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded) : Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const stream = new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'));
    const bytes = await new Response(stream).arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const sha = Array.from(new Uint8Array(digest), c => c.toString(16).padStart(2,'0')).join('');
    if (sha !== gpuPin.hashes[index]) throw Error('Invalid accelerator');
    return new Blob([bytes], {type:index ? 'application/wasm' : 'text/javascript'});
  }

  function readAssets(job,url) {
    return new Promise((resolve,reject) => {
      const script = document.createElement('script');
      let settled = false;
      function finish(error,parts) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        delete job.cancelResource;
        script.onload = script.onerror = null;
        delete script.m4aParts;
        script.remove();
        if (error) reject(error); else resolve(parts);
      }
      const timer = setTimeout(() => finish(gpuError('gpu-resource-timeout')),35000);
      job.cancelResource = () => finish(cancelled());
      script.src = url.href;
      // Chromium treats file URLs as opaque origins. The two payload digests
      // remain mandatory everywhere, including for the second HTTP(S) attempt.
      if (url.protocol !== 'file:') script.integrity = gpuPin.integrity;
      script.onerror = () => finish(gpuError('gpu-resource'));
      script.onload = async () => {
        if (settled) return;
        try {
          const encoded = script.m4aParts;
          delete script.m4aParts;
          if (!Array.isArray(encoded) || encoded.length !== gpuPin.hashes.length) throw Error();
          const parts = await Promise.all(Array.from(encoded,uncompress));
          finish(null,parts);
        } catch { finish(gpuError('gpu-integrity')); }
      };
      try { document.head.append(script); }
      catch { finish(gpuError('gpu-resource')); }
    });
  }

  async function getAssets(job) {
    if (acceleration) return acceleration;
    const url = localSDK ? new URL('accelerator.js',scriptURL) : new URL('vision/accelerator.js',location.href);
    if (!['https:','http:','file:'].includes(url.protocol) || url.protocol!==location.protocol ||
        url.origin!==location.origin || url.host!==location.host) throw gpuError('gpu-origin');
    // A script error is opaque (connection, HTTP, CSP or SRI). Never mutate
    // its URL or integrity, retry a rejected payload, or retry a file:// load.
    let parts;
    try { parts = await readAssets(job,url); }
    catch (error) {
      active(job);
      if (error?.[gpuReason]!=='gpu-resource'||url.protocol==='file:') throw error;
      job.progress(45,'resource-retry');
      await new Promise((resolve,reject) => {
        const timer = setTimeout(resolve,350);
        job.cancelResource = () => { clearTimeout(timer); reject(cancelled()); };
      });
      delete job.cancelResource;
      active(job);
      resourceRetried = true;
      parts = await readAssets(job,url);
    }
    active(job);
    acceleration = parts;
    return parts;
  }

  function attach(worker) {
    function fail(error) {
      if (worker !== engine) return;
      if (exchange) return exchange.reject(error);
      // An idle GPU may disappear between operations. Rebuild from the same
      // immutable CPU blobs on the next request without asking for the ZIP.
      if (backend === 'webgpu') fallback = error?.[gpuReason] || 'gpu-worker';
      else current = source = null;
      stopWorker();
    }
    worker.onerror = () => fail(backend==='webgpu'?gpuError('gpu-worker'):Error('Vision worker failed'));
    worker.onmessageerror = () => fail(backend==='webgpu'?gpuError('gpu-worker'):Error('Worker transfer failed'));
    worker.onmessage = ({data}) => {
      if (engine !== worker) return;
      if (data?.error) {
        if (backend!=='webgpu') return fail(Error(data.error));
        const code = ['gpu-adapter','gpu-device','gpu-lost','gpu-validation','gpu-session','gpu-run','gpu-init'].includes(data.reason)
          ? data.reason : current?'gpu-run':'gpu-init';
        return fail(gpuError(code));
      }
      if (!exchange) return;
      if (data?.percent !== undefined) exchange.progress(data.percent,data.stage);
      else exchange.resolve(data);
    };
  }

  function send(job, message, quiet = false) {
    active(job);
    return new Promise((resolve,reject) => {
      let timer;
      function finish(fn, value) {
        if (exchange !== call) return;
        clearTimeout(timer);
        exchange = null;
        fn(value);
      }
      function arm() {
        clearTimeout(timer);
        if (backend === 'webgpu') timer = setTimeout(() => call.reject(gpuError(message.parts?'gpu-init-timeout':'gpu-timeout')), message.parts ? 45000 : 90000);
      }
      const call = exchange = {
        reject:error => finish(reject,error), resolve:data => finish(resolve,data),
        progress(p, stage) {
          arm();
          if (quiet) return;
          try { job.progress(Math.min(99,p),stage); }
          catch (error) { call.reject(error); }
        }
      };
      arm();
      try { engine.postMessage(message, message.pixels ? [message.pixels.buffer] : []); }
      catch (error) { call.reject(backend==='webgpu'?gpuError('gpu-worker'):error); }
    });
  }

  async function launch(job, useGPU, quiet = false) {
    active(job);
    stopWorker();
    const parts = {...source.parts};
    let code = parts['worker.js'];
    delete parts['worker.js'];
    if (useGPU) {
      job.progress(45,'webgpu');
      let timer;
      try {
        const deadline = new Promise((_,reject) => { timer = setTimeout(() => reject(gpuError('gpu-adapter-timeout')),10000); });
        const probe = Promise.resolve().then(() => navigator.gpu.requestAdapter({powerPreference:'high-performance'}))
          .catch(() => { throw gpuError('gpu-adapter'); });
        const adapter = await Promise.race([probe,deadline]);
        if (!adapter || adapter.info?.isFallbackAdapter || adapter.isFallbackAdapter) throw gpuError('unsupported');
      } finally { clearTimeout(timer); }
      active(job);
      const assets = await getAssets(job);
      active(job);
      [code,parts['runtime.wasm']] = assets;
    }
    const url = URL.createObjectURL(code);
    try { engine = new Worker(url); }
    catch (error) { throw useGPU?gpuError('gpu-worker'):error; }
    finally { URL.revokeObjectURL(url); }
    backend = useGPU ? 'webgpu' : 'cpu';
    attach(engine);
    const reply = await send(job,{kind:source.entry.kind,parts},quiet);
    if (!reply?.ready || (useGPU && !reply.gpu)) throw Error('Failed to start vision engine');
    if (!useGPU) source = null; // No further retries. Free our extra copy of the weights.
  }

  async function retry(job, error, inference) {
    active(job);
    if (job.callbackFailed || error?.name === 'AbortError') throw error;
    fallback = error?.[gpuReason] || (inference?'gpu-run':'gpu-init');
    stopWorker();
    job.progress(inference ? 0 : 45,'fallback');
    await launch(job,false,inference);
  }

  function load(file, options = {}) {
    return request(options, async job => {
      const mode = options.backend ?? 'auto';
      if (!['auto','cpu','gpu'].includes(mode)) throw Error('Unknown backend');
      if (!globalThis.crypto?.subtle) throw Error('SHA-256 requires HTTPS or file://');
      const candidates = pins.filter(p => p.bytes === file?.size);
      if (!candidates.length || !(file instanceof Blob)) throw Error('Unknown model ZIP size');
      job.progress(0, 'verify');
      // Read once, then hash and execute from the same immutable snapshot. No ZIP
      // filenames, paths, offsets, code or URLs from unverified input are trusted.
      const snapshot = await file.arrayBuffer();
      if (pending !== job) return;
      const digest = await crypto.subtle.digest('SHA-256', snapshot);
      if (pending !== job) return;
      const hash = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
      const pin = candidates.find(p => p.sha256 === hash);
      if (!pin) throw Error('Model ZIP SHA-256 mismatch');
      job.progress(40, 'init');
      if (pending !== job) return;
      const entry = catalog[pins.indexOf(pin)];
      const parts = {};
      for (const [name, [start, end]] of Object.entries(pin.regions)) {
        parts[name] = new Blob([new Uint8Array(snapshot, start, end - start)], {
          type: name === 'worker.js' ? 'text/javascript' : 'application/octet-stream'
        });
      }
      stopWorker();
      current = null;
      resourceRetried = false;
      source = {entry,parts};
      // MODNet INT8 was slower under WebGPU. Memory-heavy graphs also stay on
      // the CPU by default if the browser reports 4 GiB or less.
      const conservative = entry.id === 'modnet' ||
        (globalThis.navigator?.deviceMemory <= 4 && ['birefnet-lite-512','ppmatting','swin-photo'].includes(entry.id));
      const supported = !!globalThis.navigator?.gpu?.requestAdapter && !!globalThis.DecompressionStream;
      fallback = mode === 'cpu' ? '' : !supported ? 'unsupported' : mode === 'auto' && conservative ? 'policy' : '';
      const gpu = mode !== 'cpu' && !fallback;
      try {
        try { await launch(job,gpu); }
        catch (error) { if (!gpu) throw error; await retry(job,error,false); }
        active(job);
        current = entry;
        job.progress(100,'init');
        return current;
      } catch (error) {
        if (pending === job) { stopWorker(); source = current = null; }
        throw error;
      }
    });
  }

  function run(imageData, {task, scale = 2, level = 2, onProgress, signal} = {}) {
    return request({onProgress, signal}, async job => {
      if (!current) throw Error('Load a vision model first');
      if (!(imageData instanceof ImageData) || !(imageData.data instanceof Uint8ClampedArray)) {
        throw TypeError('Expected RGBA8 ImageData');
      }
      if (current.kind === 'enhance') {
        if (task === 'upscale' ? ![2, 4].includes(scale) : task !== 'denoise' || ![1, 2, 3].includes(level)) {
          throw Error('Expected upscale (2/4) or denoise (1/2/3)');
        }
      } else if (task !== 'remove') throw Error('Expected remove');
      if (task !== 'upscale') scale = 1;
      const {width, height} = imageData;
      if (width * height * scale * scale > (task === 'remove' ? 32000000 : 16000000)) {
        throw RangeError('Image too large');
      }
      job.progress(0,task);
      // Preserve one private snapshot for CPU replay even if the caller edits
      // the original ImageData during GPU inference. Never detach the caller's data.
      const input = imageData.data.slice();
      async function infer() {
        const pixels = backend === 'webgpu' ? input.slice() : input;
        const out = await send(job,{pixels,width,height,task,scale,level});
        if (out.width !== width*scale || out.height !== height*scale || !(out.pixels instanceof Uint8ClampedArray)) {
          throw Error('Unexpected output shape');
        }
        return new ImageData(out.pixels,out.width,out.height);
      }
      try {
        if (!engine) await launch(job,false,true);
        let image;
        try { image = await infer(); }
        catch (error) {
          if (backend !== 'webgpu') throw error;
          await retry(job,error,true);
          image = await infer();
        }
        job.progress(100,task);
        return image;
      } catch (error) {
        if (pending === job) { stopWorker(); current = source = null; }
        throw error;
      }
    });
  }

  globalThis.Model4AgentVision = Object.freeze({catalog, load, unload, run,
    get current() { return current; },
    get backend() { return backend; },
    get resourceRetried() { return resourceRetried; },
    get fallback() { return fallback; }
  });
})();
