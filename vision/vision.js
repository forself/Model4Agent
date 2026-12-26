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
  let worker, current, pending;
  const cancelled = () => new DOMException('Cancelled', 'AbortError');

  function settle(job, error, result) {
    if (pending !== job) return;
    pending = null;
    job.signal?.removeEventListener('abort', job.cancel);
    error ? job.reject(error) : job.resolve(result);
  }

  function stop() {
    worker?.terminate();
    worker = current = null;
  }

  function unload() {
    stop();
    if (pending) settle(pending, cancelled());
  }

  function request({onProgress, signal}, start) {
    if (pending) return Promise.reject(Error('Vision engine busy'));
    if (signal?.aborted) return Promise.reject(cancelled());
    return new Promise((resolve, reject) => {
      const job = pending = {resolve, reject, onProgress, signal, cancel: unload};
      signal?.addEventListener('abort', job.cancel, {once: true});
      Promise.resolve().then(() => {
        if (pending === job) return start(job);
      }).catch(error => settle(job, error));
    });
  }

  function attach(engine, entry) {
    const fail = error => {
      if (worker !== engine) return;
      stop();
      if (pending) settle(pending, error);
    };
    engine.onerror = () => fail(Error('Vision worker failed'));
    engine.onmessageerror = () => fail(Error('Vision worker transfer failed'));
    engine.onmessage = ({data}) => {
      if (worker !== engine || !pending) return;
      const job = pending;
      try {
        if (data.error) return fail(Error(data.error));
        if (data.percent !== undefined) return job.onProgress?.(data.percent, data.stage);
        if (data.ready) {
          current = entry;
          settle(job, null, entry);
        } else {
          settle(job, null, new ImageData(data.pixels, data.width, data.height));
        }
      } catch (error) { fail(error); }
    };
  }

  function load(file, options = {}) {
    return request(options, async job => {
      if (!globalThis.crypto?.subtle) throw Error('SHA-256 requires HTTPS or file://');
      const candidates = pins.filter(p => p.bytes === file?.size);
      if (!candidates.length || !(file instanceof Blob)) throw Error('Unknown model ZIP size');
      job.onProgress?.(0, 'verify');
      // Read once, then hash and execute from the same immutable snapshot. No ZIP
      // filenames, paths, offsets, code or URLs from unverified input are trusted.
      const snapshot = await file.arrayBuffer();
      if (pending !== job) return;
      const digest = await crypto.subtle.digest('SHA-256', snapshot);
      if (pending !== job) return;
      const hash = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
      const pin = candidates.find(p => p.sha256 === hash);
      if (!pin) throw Error('Model ZIP SHA-256 mismatch');
      job.onProgress?.(40, 'init');
      if (pending !== job) return;
      const entry = catalog[pins.indexOf(pin)];
      const parts = {};
      for (const [name, [start, end]] of Object.entries(pin.regions)) {
        parts[name] = new Blob([new Uint8Array(snapshot, start, end - start)], {
          type: name === 'worker.js' ? 'text/javascript' : 'application/octet-stream'
        });
      }
      const url = URL.createObjectURL(parts['worker.js']);
      delete parts['worker.js'];
      stop();
      try {
        worker = new Worker(url);
        attach(worker, entry);
        worker.postMessage({kind: entry.kind, parts});
      } catch (error) {
        stop();
        throw error;
      } finally { URL.revokeObjectURL(url); }
    });
  }

  function run(imageData, {task, scale = 2, level = 2, onProgress, signal} = {}) {
    return request({onProgress, signal}, job => {
      if (!worker || !current) throw Error('Load a vision model first');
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
      job.onProgress?.(0, task);
      if (pending !== job) return;
      const pixels = imageData.data.slice();
      worker.postMessage({pixels, width, height, task, scale, level}, [pixels.buffer]);
    });
  }

  globalThis.Model4AgentVision = Object.freeze({catalog, load, unload, run, get current() { return current; }});
})();
