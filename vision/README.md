# Model4Agent Vision

## 本機使用

以傳統 script 載入 [vision.js](vision.js)。在使用者操作時開啟選檔器，選取 [模型清單](#api) 對應的原始 ZIP。ZIP 已內含權重、推論引擎與授權，執行時無須解壓縮、安裝 Node.js 或連線。程式不自動下載或保存模型與影像。下載不在清單內的 ZIP，或自行重新壓縮，會使 SHA-256 驗證失敗。

需有 Web Crypto、WebAssembly SIMD 和 Blob Worker。請用支援這些功能的近期 Chrome 或 Edge，從 HTTPS、localhost 或 file:// 開啟。CSP 可使用下列限制。

```text
default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none'
```

## 運算模式與回退

兩個網頁共用 Model4Agent 的 `vision/vision.js` 與 `vision/accelerator.js`。自行整合時請一併保留這兩個檔案。若將 SDK 編譯進另一支程式，請保留頁面根目錄下的 `vision/accelerator.js`。加速器只在需要時讀取，直接以檔案開啟亦可使用。手動選擇的原始 ZIP 提供權重、CPU 引擎及授權。

- `backend:'auto'` 為預設值。MODNet INT8 在測試機上以 CPU 較快。瀏覽器回報裝置記憶體不超過 4 GiB 時，也優先讓 BiRefNet Lite 512、PP-Matting 與 Swin-UNet Photo 使用 CPU。其他模型優先試用硬體 WebGPU。這些是預設選擇，實際效能因裝置而異。
- `backend:'gpu'` 優先使用硬體 WebGPU。部分運算仍會在 CPU 執行。初次載入需要解壓加速器及編譯著色器。若顯示卡不支援半精度，BiRefNet Lite 512 會在記憶體中展開為單精度，增加記憶體用量。
- `backend:'cpu'` 只使用 ZIP 內的 WASM 引擎，略過顯示卡偵測與加速器載入。切換模式請重新載入模型。

讀取 `backend` 查看實際的 `webgpu` 或 `cpu` 路徑。`fallback` 為空字串或下表中的原因碼。推論失敗會重新啟動 CPU 引擎，用原始像素重試一次。取消或模型 ZIP 驗證失敗不會重試。若系統因記憶體不足直接關閉分頁，網頁就無法自動重試。低記憶體裝置建議選擇 CPU 或小模型。

同源 HTTP(S) 加速器腳本載入錯誤可能來自網路、HTTP、CSP 或 SRI，瀏覽器不會指明是哪一種。等待 350 毫秒後，程式以相同網址和相同 SRI 再試一次，仍受同一份 CSP 限制。若第二次也失敗，則使用已驗證模型包的 CPU 引擎。發出第二次請求時，`resourceRetried` 會變為 true。從本機檔案開啟、加速器內容驗證失敗、逾時、取消或卸載都不會再發出資源請求。載入成功後同一分頁可重用加速器。

| fallback | 原因 / Reason |
| --- | --- |
| policy / unsupported | 自動模式選擇 CPU 或環境不支援 / CPU policy or unsupported hardware |
| gpu-adapter / gpu-adapter-timeout | 查詢顯示卡失敗或逾時 / Adapter request or timeout |
| gpu-origin | 加速器來源不符 / Origin mismatch |
| gpu-resource / gpu-resource-timeout | 載入加速器失敗或逾時 / Script error or timeout |
| gpu-integrity | 加速器解壓或雜湊驗證失敗 / Payload decoding or digest |
| gpu-worker | 背景運算程序啟動或通訊失敗 / Worker startup or communication |
| gpu-device / gpu-lost / gpu-validation | 顯示卡連線、裝置中斷、驗證 / Device request, lost device or validation |
| gpu-session / gpu-init / gpu-init-timeout | 載入模型、引擎初始化或逾時 / Session, initialization or startup timeout |
| gpu-run / gpu-timeout | 推論失敗或逾時 / Inference error or timeout |

## API

```js
const vision = globalThis.Model4AgentVision;
const options = {backend:'auto', onProgress(percent, stage) { console.log(stage, percent); }};
const model = await vision.load(fileInput.files[0], options);
const input = context.getImageData(0, 0, canvas.width, canvas.height);
const operation = model.kind === 'enhance'
  ? {task:'upscale', scale:2}
  : {task:'remove'};
const result = await vision.run(input, {...options, ...operation});
console.log(vision.backend, vision.fallback, vision.resourceRetried);
canvas.width = result.width;
canvas.height = result.height;
context.putImageData(result, 0, 0);
vision.unload();
```

- `catalog` 列出 id、name、kind、url、archive、bytes、sha256 和 license。同一用途可有多個型號。請以唯一的 id 確認模型身分，kind 僅供篩選用途。載入成功會回傳該項目，亦可讀取 `current`。
- `object` 預設使用 U²-NetP（`u2netp`）。選擇 `birefnet-lite-512` 時，請另行載入其 ZIP。它採 512 × 512 分段推論與通道分拆，影像輸出尺寸維持原大小。較小裝置建議先用 U²-NetP。
- `portrait` 與 `object` 可用 `task:'remove'`。只更新透明度，保留輸入 RGB 及原本透明區域，最多 3,200 萬像素。透明像素仍可能保存背景色彩，請勿當作永久遮隱工具。
- `enhance` 可用 `task:'denoise', level:1`、2 或 3，或 `task:'upscale', scale:2`、4。預設等級與倍率各為 2。兩款模型都分塊處理，最多輸出 1,600 萬像素。大型影像可能需數分鐘，waifu2x CUnet 適合插畫，4 倍放大採連續兩次 2 倍推論。Swin-UNet Photo 使用照片權重並支援原生 4 倍放大。
- 一次只執行一項操作。load 和 run 都可傳入 `{signal, onProgress}`。進度由 0 至 100，階段為 verify、webgpu、resource-retry、init、fallback、remove、upscale 或 denoise。取消時會終止 worker 並卸載模型，後續操作需重新選檔。原圖資料保持不變。
- 授權及資料集界限見 [中英文通知](NOTICES.md)。各獨立模型包的 licenses 目錄附原文。

## Model selection

Keep the original v1.3.0 ZIPs for modnet, u2netp and waifu2x. The v1.4.0 catalog also accepts ppmatting-v2, ppmatting and swin-photo. Use the unique model ID to match an active pack to a selection. Version 1.5.0 adds the optional memory-efficient `birefnet-lite-512` model to object removal alongside the default `u2netp`. All three categories have multiple models. The controller identifies the local file by size and SHA-256 and returns the verified catalog entry.

## WebGPU and CPU fallback

Keep `vision/vision.js` and `vision/accelerator.js` together. If the client is bundled, retain the latter under the page's `vision/` directory. Both work from a local file. The application loads the accelerator on demand. The original ZIP remains unchanged and contains the CPU runtime.

- `auto` is the default. It favors CPU for MODNet INT8 and, on browsers reporting 4 GiB of device memory or less, BiRefNet Lite 512, PP-Matting and Swin-UNet Photo. Otherwise it tries hardware WebGPU. Device performance varies.
- `gpu` prefers WebGPU. Some operators still use the CPU. First use includes initialization and shader compilation. BiRefNet Lite 512 expands its weights in memory on hardware without shader-f16 support.
- `cpu` skips GPU probing and accelerator loading. Reload the model to change modes.

When a same-origin HTTP(S) accelerator script fails to load, the browser reports an opaque error. The SDK waits 350 ms and retries once with the identical URL and SRI, subject to the same CSP. `resourceRetried` records the second request. The SDK never retries a file:// read, rejected payload digest, timeout or cancellation. A successful load is reused in this page only.

Inspect `backend` and `fallback` after loading and after each run. A GPU failure switches the session to the CPU, replaying the original pixels once if needed. Invalid model ZIPs and user cancellations never trigger a retry. A browser tab terminated by the system cannot recover automatically.

The accelerator contains ONNX Runtime Web 1.31.1 (MIT) and the BiRefNet Lite graph adaptation (MIT). The application includes third-party notices and original licenses. Preserve them when redistributing. See [notices](../THIRD_PARTY_NOTICES.md).

## Reproduction and verification

From the Model4Agent repository root, use Node.js 22 or later and run the following commands. These are developer steps only.

```sh
npm ci
# Only needed to rebuild BiRefNet Lite 512 on a cache miss (Python 3.12)
python -m pip install numpy==2.5.5 onnx==1.24.0
node vision/build.mjs --download
node vision/build.mjs --check
node vision/test-fallback.mjs
node vision/test-resources.mjs --app model --all
node vision/test-resources.mjs --app image --root ../Image4Agent/dist/web --all
node vision/test.mjs chrome
node vision/test.mjs msedge
```

The first build downloads pinned models if missing, stores them under `output/vision`, builds a single-threaded WebAssembly worker and generates seven independent ZIPs with SHA-256 sidecars under `dist/vision`. For BiRefNet Lite, the builder verifies the original FP16 ONNX file and the SHA-256 of its locally converted 512 graph. No Python runtime is shipped or required by the browser. The waifu2x download uses verified byte ranges from the official upstream archive. Later builds use local weights. The build refreshes the embedded catalog only after checking all model hashes and ZIP contents. Use `--check` to reproduce archives in memory and compare both files and pins without changing them.

The offline browser tests exercise the API with synthetic RGBA data, reject a modified archive, switch packs, preserve original pixels, compare denoising levels, cross tile boundaries, run both native and two-pass 4× enlargement and cancel a worker. The JSON outputs are in `output/vision`. These tests check execution and pixel invariants. They do not measure perceptual quality on photographs.

To rebuild or check just the shared accelerator, run `node vision/build-gpu.mjs` or `node vision/build-gpu.mjs --check`. These steps need no model weights. The full build also verifies the FP16 and FP32 BiRefNet graph conversions and all seven frozen archives. The separate Python audit compares the old and new subgraphs on deterministic tensors using ONNX.

```sh
python vision/audit-tiles.py output/vision/birefnet-lite-512.onnx vision/convert-tiles.mjs
```

The fallback test injects GPU failure events and runs the actual CPU worker offline with the U²-NetP ZIP. For real hardware integration checks with `vision/test.mjs`, set `VISION_BACKEND` to `auto`, `gpu` or `cpu`. An optional third argument after the browser name limits the test to one model, for example `node vision/test.mjs chrome u2netp`. Set `VISION_REQUIRE_GPU=1` on a GPU test machine to fail the run on unexpected CPU fallback. Leave this unset for CPU-only and low-memory devices.
