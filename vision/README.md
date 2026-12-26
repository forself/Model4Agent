# Model4Agent Vision

## 本機使用

以傳統 script 載入 [vision.js](vision.js)。在使用者操作時開啟選檔器，選取 [模型清單](#api) 對應的原始 ZIP。ZIP 已內含權重、推論引擎與授權，執行時無須解壓縮、安裝 Node.js 或連線。程式不自動下載或保存模型與影像。下載不在清單內的 ZIP，或自行重新壓縮，會使 SHA-256 驗證失敗。

需有 Web Crypto、WebAssembly SIMD 和 Blob Worker。請用支援這些功能的近期 Chrome 或 Edge，從 HTTPS、localhost 或 file:// 開啟。CSP 可使用下列限制。

```text
default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none'
```

## API

```js
const vision = globalThis.Model4AgentVision;
const options = {onProgress(percent, stage) { console.log(stage, percent); }};
const model = await vision.load(fileInput.files[0], options);
const input = context.getImageData(0, 0, canvas.width, canvas.height);
const operation = model.kind === 'enhance'
  ? {task:'upscale', scale:2}
  : {task:'remove'};
const result = await vision.run(input, {...options, ...operation});
canvas.width = result.width;
canvas.height = result.height;
context.putImageData(result, 0, 0);
vision.unload();
```

- `catalog` 列出 id、name、kind、url、archive、bytes、sha256 和 license。同一用途可有多個型號。請以唯一的 id 確認模型身分，kind 僅供篩選用途。載入成功會回傳該項目，亦可讀取 `current`。
- `object` 預設使用 U²-NetP（`u2netp`）。選擇 `birefnet-lite-512` 時，請另行載入其 ZIP。它採 512 × 512 分段推論與通道分拆，影像輸出尺寸維持原大小。較小裝置建議先用 U²-NetP。
- `portrait` 與 `object` 可用 `task:'remove'`。只更新透明度，保留輸入 RGB 及原本透明區域，最多 3,200 萬像素。透明像素仍可能保存背景色彩，請勿當作永久遮隱工具。
- `enhance` 可用 `task:'denoise', level:1`、2 或 3，或 `task:'upscale', scale:2`、4。預設等級與倍率各為 2。兩款模型都分塊處理，最多輸出 1,600 萬像素。大型影像可能需數分鐘，waifu2x CUnet 適合插畫，4 倍放大採連續兩次 2 倍推論。Swin-UNet Photo 使用照片權重並支援原生 4 倍放大。
- 一次只執行一項操作。load 和 run 都可傳入 `{signal, onProgress}`。進度由 0 至 100，階段為 verify、init、remove、upscale 或 denoise。取消時會終止 worker 並卸載模型，後續操作需重新選檔。原圖資料保持不變。
- 授權及資料集界限見 [中英文通知](NOTICES.md)。各獨立模型包的 licenses 目錄附原文。

## Model selection

Keep the original v1.3.0 ZIPs for modnet, u2netp and waifu2x. The v1.4.0 catalog also accepts ppmatting-v2, ppmatting and swin-photo. Use the unique model ID to match an active pack to a selection. Version 1.5.0 adds the optional memory-efficient `birefnet-lite-512` model to object removal alongside the default `u2netp`. All three categories have multiple models. The controller identifies the local file by size and SHA-256 and returns the verified catalog entry.

## Reproduction and verification

From the Model4Agent repository root, use Node.js 22 or later and run the following commands. These are developer steps only.

```sh
npm ci
# Only needed to rebuild BiRefNet Lite 512 on a cache miss (Python 3.12)
python -m pip install numpy==2.5.5 onnx==1.24.0
node vision/build.mjs --download
node vision/build.mjs --check
node vision/test.mjs chrome
node vision/test.mjs msedge
```

The first build downloads pinned models if missing, stores them under `output/vision`, builds a single-threaded WebAssembly worker and generates seven independent ZIPs with SHA-256 sidecars under `dist/vision`. For BiRefNet Lite, the builder verifies the original FP16 ONNX file and the SHA-256 of its locally converted 512 graph. No Python runtime is shipped or required by the browser. The waifu2x download uses verified byte ranges from the official upstream archive. Later builds use local weights. The build refreshes the embedded catalog only after checking all model hashes and ZIP contents. Use `--check` to reproduce archives in memory and compare both files and pins without changing them.

The offline browser tests exercise the API with synthetic RGBA data, reject a modified archive, switch packs, preserve original pixels, compare denoising levels, cross tile boundaries, run both native and two-pass 4× enlargement and cancel a worker. The JSON outputs are in `output/vision`. These tests check execution and pixel invariants. They do not measure perceptual quality on photographs.
