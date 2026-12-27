# 印刷文字辨識離線包

這份 ZIP 供 Model4Agent 與 Image4Agent 讀取。請保留整份原檔，在印刷文字辨識選擇英文、繁體中文或日文時載入。程式先驗證整個 ZIP，再解開選定的語言與本機推論引擎。使用者圖片不隨模型包送出。

## 授權與來源

- Tesseract.js 6.0.1 與 Tesseract.js-core 6.1.2 採 Apache-2.0。核心另含多項原生程式庫，各有授權。模型是 tessdata_fast 4.1.0 的 eng、chi_tra、jpn，只做 gzip 壓縮，未重新訓練。檔案由 Pdf4Agent 已稽核的版本匯入，來源和 SHA-256 見 `licenses/ocr.json`。
- 原版外接 WASM 的載入器使用 Tesseract.js 預期的 .wasm.js 檔名。選定的核心、語言資料與 worker 在記憶體內組合，原始檔案沒有修改。核心版本的原生子模組記錄用於說明來源，並非獨立的可重製建置證明。
- 請完整保留 `vendor/licenses/ocr/` 的上游授權和第三方通知，包含 JavaScript 套件及 Leptonica、Tesseract、GIF、JPEG、PNG、TIFF、WebP、openlibm、zlib、Emscripten、musl 的聲明和專利通知。包裝工具與整合程式沿用 Model4Agent 和 Pdf4Agent 的 MIT 授權，見 `licenses/`。
