# 文件模型與推論介面 / Document engines

## 繁體中文

Model4Agent 是文件模型程式的維護來源。registry.json 列出七組功能、建置腳本、四個選用模型包和使用端資源的 SHA-256。選用包沿用首次發行的網址與授權，使用者自行選檔。開啟模型中心或載入檢索功能不會下載它們。

* 在 Pdf4Agent 開發環境執行 `npm run vendor:ai`，將已提交的本目錄 js 與 scripts 原樣匯入相對應的路徑。直接開啟網頁時不需 Git 或相鄰專案。`npm run verify:ai` 可獨立檢查匯入結果。需要更新引擎時先在這裡修改，再重新匯入。
* js/ocr-runtime.js 提供 Model4AgentOCR.create()。印刷用 print() 或 recognizeLines()，手寫用 handwriting()。使用端提供檔案讀取、語系、模型包與進度回報，工作結束後呼叫 session.close()。手寫支援 PP-OCRv6、GLM-OCR 與 PP 選用的繁中校正。GLM 優先使用 WebGPU，支援 CPU 備援。
* js/translation-engine.js 提供 translateUnits、verifyPack 與 japaneseFont。處理繁中、英文、日文和經英文中介的兩個方向。選取段落、覆蓋原文、字級、排版、編輯和匯出由使用端處理。
* js/scan-detector.js、scan-unwarp.js、scan-palm.js 分別提供 DocAligner 四角預測、UVDoc 曲面預測與手掌評分。為相容既有工作執行緒及離線包，沿用原有檔名和匯出名稱。裁切、手動調整、影片擷取和輸出仍由使用端負責。
* scripts 內的建置配方使用 Pdf4Agent 的相對路徑、授權檔與開發相依套件，請在匯入後的 Pdf4Agent 執行。模型權重、校正字典、Tesseract、掃描執行庫和字型由使用端及模型包提供，不放進這個開發套件。上游程式與授權見主目錄 THIRD_PARTY_NOTICES.md。

## English

Model4Agent owns the document inference code. registry.json maps seven capabilities to runtime files and lists packaging recipes, opt-in packs and host resource hashes. The four existing archives retain their original URLs and licenses. Neither the model center nor retrieval automatically downloads document models.

In a Pdf4Agent development checkout, run `npm run vendor:ai` to import the committed js and scripts directories at their original relative paths. Run `npm run verify:ai` to verify the offline copy independently. Change engines here first. End users need neither Git nor adjacent repositories.

Model4AgentOCR.create() provides print(), recognizeLines() and handwriting() sessions. Supply the host's loaders, language, pack and progress callbacks. Close sessions after use. PP-OCRv6 supports optional Traditional Chinese correction. GLM-OCR prefers WebGPU and supports CPU fallback. The translation ES module exports translateUnits(), verifyPack() and japaneseFont(). Chinese and Japanese pivot through English. The host controls page selection, editing and rendering. Scan engines retain PdfScanDetector.detect, PdfScanUnwarp.infer and palmScore for compatibility. The host handles geometry, video selection and PDF output.

Run document build recipes inside the importing Pdf4Agent tree with its development dependencies, licenses and source assets. The host and optional archives supply weights, dictionaries, Tesseract, scan runtimes and fonts. See the root THIRD_PARTY_NOTICES.md for attribution.

## 運算裝置 / Compute devices

| 功能 / Engine | 自動選擇 / Automatic |
|---|---|
| Tesseract | CPU / WASM |
| PP-OCRv6 | 已知少於 16 頁且總渲染像素少於 300 萬時用 CPU，其餘優先 WebGPU。CPU if known to be under 16 pages **and** 3 million rendered pixels in total. Prefer WebGPU otherwise. |
| GLM-OCR | 優先 WebGPU，可用同一份 Q4 權重在 CPU 上執行。Prefer WebGPU, with the same verified Q4 weights on CPU. |
| Bergamot | CPU。手動選用 WebGPU 時，符合條件的大型 int8 矩陣可交給顯示卡。CPU by default. Manual WebGPU uses the GPU for eligible large int8 matrix products. |

```js
const runtime = Model4AgentOCR.create({backend:'auto', onBackend:reportDevice});
const session = await runtime.handwriting({
  mode:'handwriting', pack, signal, pageCount, documentPixels
});
try {
  const lines = await session.recognize(pixels, {scale});
} finally {
  session.close();
}

const output = await translateUnits(pages, {
  source:'zh-Hant', target:'ja', translationPack, signal,
  backend:'gpu', onBackend:reportDevice
});
```

`backend` 可選 `auto`、`cpu`、`gpu`。手動選用 WebGPU 仍有 CPU 備援。辨識時由 `onBackend` 回報 `mode`、`backend`、`reason`。初始化或辨識失敗時重建同一模型的 CPU 工作執行緒，必要時用像素副本重試該頁。請以每一頁實際渲染寬高乘積的總和提供 `documentPixels`。PP 門檻依本機短稿及密集手寫測試選定，實際效果隨裝置和文件而異。GLM 的 CPU 模式可能需要數 GiB 記憶體及較長時間。

翻譯混合運算需支援 WebAssembly JSPI 及硬體 WebGPU。短句可能全程使用 CPU。每批回報 `from`、`to`、`backend`、`reason`、`requested` 與該方向累計 `dispatch`，經英文中介時分兩步。GPU 不支援或運算失敗會以 CPU 接手。取消操作及模型 ZIP 驗證失敗皆停止，沒有雲端備援。

Pass `auto`, `cpu` or `gpu` as `backend`. Manual WebGPU retains local CPU fallback. OCR reports `mode`, `backend` and `reason` through `onBackend`. Failed GPU initialization or inference starts a fresh CPU worker for the same model and retries the page from a private pixel copy when needed. Set `documentPixels` to the sum of the width times height of each rendered page. PP thresholds reflect local tests of short and dense pages. Results will vary by device and document. GLM on CPU can take several GiB of memory and substantially more time.

Hybrid translation requires hardware WebGPU and WebAssembly JSPI. Short sentences may run entirely on CPU. Each batch reports `from`, `to`, `backend`, `reason`, `requested` and cumulative `dispatch` for its direction. The English pivot has two stages. Unsupported or failed GPU operations use CPU. Cancellation and failed model pack verification stop processing. There is no cloud fallback.

### 資源重試與診斷 / Loading and diagnostics

啟動掃描前請載入 `js/document-resources.js`。翻譯及手掌偵測已匯入此模組。手寫辨識需要時會透過 `loadScript(path, signal)` 載入。提供自訂載入器時，由載入器負責該資源的完整性及重試。印刷 OCR 支援主程式提供的 `assets.prepareOne(name, signal)` 和 `assets.module(path, signal)`，仍相容既有的 `prepare(name)` 與 `url(path)`。

HTTP(S) 的同源指令碼或工作執行緒載入失敗時，等待 350 毫秒後以相同網址與原有校驗條件重試一次。瀏覽器可能把連線問題及 SRI 阻擋都回報為載入錯誤。兩次都不接受校驗失敗的內容。工作執行緒回報載入成功後才傳入模型與頁面。直接開啟檔案、取消、逾時、模型包或解壓內容比對失敗都不重新下載。加速元件無法使用時，PP 改用已驗證模型包內的 CPU 引擎。兩種後端共用的必要資源無法載入時，該操作會停止。

Load `js/document-resources.js` before using the scan APIs. Translation and palm detection import it directly. Handwriting loads it through `loadScript(path, signal)` on demand. A custom script loader owns verification and retries for its own requests. Print OCR accepts optional host methods `assets.prepareOne(name, signal)` and `assets.module(path, signal)` alongside `prepare(name)` and `url(path)`.

HTTP(S) script and worker bootstrap errors allow one retry after 350 ms with the same local URL and existing integrity requirements. Browsers may report either a connection error or an SRI block through the same script error event. Both attempts enforce the pin. The worker confirms startup before receiving any model or document. Direct file access, cancellation, timeouts and failed archive or payload checks never trigger a download retry. PP can run on the verified CPU engine if its accelerator fails. An unavailable dependency shared by both backends stops the operation.

| 回報 / Field | 說明 / Meaning |
| --- | --- |
| `resourceRetried: true` | 資源已重試一次，實際後端以 `backend` 為準。One additional resource request was attempted. Read `backend` for the actual processor. |
| `gpu-origin`, `gpu-resource`, `gpu-integrity` | 來源不符、載入失敗、內容校驗失敗。Origin rejected, load failure or invalid payload. |
| `gpu-adapter`, `gpu-device`, `gpu-session`, `gpu-worker` | 介面、裝置、推論引擎或工作執行緒初始化。Adapter, device, inference session or worker setup. |
| `gpu-lost`, `gpu-validation`, `gpu-run`, `gpu-timeout` | 裝置中斷、裝置驗證、運算失敗或逾時。Device loss, validation, inference failure or timeout. |
| `wasm-only` | 印刷 OCR 與掃描維持本機 CPU。Print OCR and scan inference run locally on CPU. |

### 開發與驗證 / Development and verification

從 Model4Agent 根目錄執行。Run these commands from the Model4Agent root.

- `node engines/gpu/build.mjs` 重建 PP 加速資源與 GLM 的 CPU 嵌入運算圖。Rebuild the PP accelerator and the GLM CPU embedding graph.
- `node engines/gpu/build.mjs --check` 核對可重建內容。Check generated data and integrity pins.
- `node engines/gpu/test.mjs` 驗證裝置選擇、取消、故障回退，以及本機 HTTP 上的六種工作執行緒與資源重試。Check routing, cancellation, fallback, all six worker bootstraps and resource retries over loopback HTTP.
- `node engines/gpu/test.mjs --packs` 使用原版離線模型 ZIP 做瀏覽器驗證。Use the original offline model packs in Chromium. Set `PDF4AGENT_PACKS` to the pack folder or use the default sibling `../Pdf4Agent/dist`.

[文件模型授權通知 / Document engine notices](NOTICES.md)
