# 圖片文件橋接 / Image document bridge

`build.mjs` 將共用文件引擎與離線資源轉為可由瀏覽器應用程式打包的 ES 模組。使用端直接開啟自己的 `index.html` 即可。模型由使用者提供，程式不會上傳內容或自動下載模型。

Build the adapter locally with Node and the repository lockfile. Consumers bundle the resulting ES module into their trusted browser script. End users need no build tools, web server or network. Models are selected locally as ZIP files.

```sh
node image-docs/pack.mjs --pdf ../Pdf4Agent
node image-docs/pack.mjs --check --pdf ../Pdf4Agent
node image-docs/build.mjs
node image-docs/build.mjs --check
node image-docs/test.mjs --devices gpu --parallel
```

- `pack.mjs` 從指定 Pdf4Agent 的授權清單匯入本地檔案，核對每檔雜湊，建立 `dist/Model4Agent-Tesseract.zip`。單用 `--check` 可驗證已建立的離線包。
- `build.mjs` writes `dist/image-docs/`. To import directly, use `--out ../Image4Agent/vendor/image-docs --accelerator ../Image4Agent/vision/ocr-accelerator.js`. Repeat with `--check` to verify both destinations. Preserve the notices, source, and licenses in the consumer distribution.
- 測試需要已安裝的 Chrome。PP、GLM、翻譯 ZIP 預設位於 `../Pdf4Agent/dist`，可設定 `PDF4AGENT_PACKS`。使用 `--cases eng,chi_tra,jpn` 可只測試印刷包。
- The browser test runs offline file URLs and loopback HTTP at 1366, 768 and 390 CSS pixels. Omit `--devices gpu` to include forced CPU. Add `--require-gpu` to forbid fallback on GPU test cases. The test report is under `dist/image-docs-test/`.

```js
import JSZip from 'jszip/dist/jszip.min.js'
import {createImageDocs, packs} from './vendor/image-docs/index.js'
const docs = createImageDocs({zip: JSZip, accelerator: 'vision/ocr-accelerator.js'})
const controller = new AbortController()
const options = {backend: 'auto', signal: controller.signal, onProgress, onBackend}
const lines = await docs.ocr(canvas, {...options, mode: 'print', language: 'eng', pack: printFile})
const translated = await docs.translate(lines.map(line => line.text),
  {...options, source: 'en', target: 'zh-Hant', pack: translationFile})
```

`packs` 提供檔案名稱、位元組數、SHA-256 與下載連結。OCR 輸入為不超過 1,600 萬像素的 2D canvas，回傳各行 `{text, box: [left, top, right, bottom], confidence}`。座標為原圖像素，信心值介於 0 與 1，無分數時為 null。印刷 `print` 支援 `eng`、`chi_tra`、`jpn`，手寫選 `handwriting` 或 `glm`。翻譯支援 `en`、`zh-Hant`、`ja`，中日互譯經英文中介。

Select `auto`, `gpu` or `cpu`. Printing uses CPU. Handwriting and hybrid translation follow the shared engines' fallback policies. `onProgress(fraction, stage)` reports 0–1. `onBackend({backend, reason})` reports the effective device, potentially per translation leg. Cancel with `controller.abort()`. The caller receives an AbortError. Invalid ZIPs fail before their scripts can run.

For HTTP, use exact SHA-256 script hashes for the bundled app and OCR accelerator, plus `'wasm-unsafe-eval'`. File mode uses `'self'` for packaged scripts. Both require `worker-src blob:` and work with `connect-src 'none'`. Do not allow blob scripts on the main page.

授權與來源見 [中文通知](NOTICES.zh-TW.md) 及 [印刷模型通知](PRINT.zh-TW.md)。 See [notices](NOTICES.en.md) and [print pack notices](PRINT.en.md) for terms and sources.
