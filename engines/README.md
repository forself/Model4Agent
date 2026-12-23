# 文件模型與推論介面 / Document engines

## 繁體中文

Model4Agent 是文件模型程式的維護來源。registry.json 列出七組功能、建置腳本、四個選用模型包和使用端資源的 SHA-256。選用包沿用首次發行的網址與授權，使用者自行選檔。開啟模型中心或載入檢索功能不會下載它們。

* 在 Pdf4Agent 開發環境執行 `npm run vendor:ai`，將已提交的本目錄 js 與 scripts 原樣匯入相對應的路徑。直接開啟網頁時不需 Git 或相鄰專案。`npm run verify:ai` 可獨立檢查匯入結果。需要更新引擎時先在這裡修改，再重新匯入。
* js/ocr-runtime.js 提供 Model4AgentOCR.create()。印刷用 print() 或 recognizeLines()，手寫用 handwriting()。使用端提供檔案讀取、語系、模型包與進度回報，工作結束後呼叫 session.close()。手寫支援 PP-OCRv6、GLM-OCR 與 PP 選用的繁中校正。GLM 需要 WebGPU。
* js/translation-engine.js 提供 translateUnits、verifyPack 與 japaneseFont。處理繁中、英文、日文和經英文中介的兩個方向。選取段落、覆蓋原文、字級、排版、編輯和匯出由使用端處理。
* js/scan-detector.js、scan-unwarp.js、scan-palm.js 分別提供 DocAligner 四角預測、UVDoc 曲面預測與手掌評分。為相容既有工作執行緒及離線包，沿用原有檔名和匯出名稱。裁切、手動調整、影片擷取和輸出仍由使用端負責。
* scripts 內的建置配方使用 Pdf4Agent 的相對路徑、授權檔與開發相依套件，請在匯入後的 Pdf4Agent 執行。模型權重、校正字典、Tesseract、掃描執行庫和字型由使用端及模型包提供，不放進這個開發套件。上游程式與授權見主目錄 THIRD_PARTY_NOTICES.md。

## English

Model4Agent owns the document inference code. registry.json maps seven capabilities to runtime files and lists packaging recipes, opt-in packs and host resource hashes. The four existing archives retain their original URLs and licenses. Neither the model center nor retrieval automatically downloads document models.

In a Pdf4Agent development checkout, run `npm run vendor:ai` to import the committed js and scripts directories at their original relative paths. Run `npm run verify:ai` to verify the offline copy independently. Change engines here first. End users need neither Git nor adjacent repositories.

Model4AgentOCR.create() provides print(), recognizeLines() and handwriting() sessions. Supply the host's loaders, language, pack and progress callbacks. Close sessions after use. PP-OCRv6 supports optional Traditional Chinese correction. GLM-OCR requires WebGPU. The translation ES module exports translateUnits(), verifyPack() and japaneseFont(). Chinese and Japanese pivot through English. The host controls page selection, editing and rendering. Scan engines retain PdfScanDetector.detect, PdfScanUnwarp.infer and palmScore for compatibility. The host handles geometry, video selection and PDF output.

Run document build recipes inside the importing Pdf4Agent tree with its development dependencies, licenses and source assets. The host and optional archives supply weights, dictionaries, Tesseract, scan runtimes and fonts. See the root THIRD_PARTY_NOTICES.md for attribution.
