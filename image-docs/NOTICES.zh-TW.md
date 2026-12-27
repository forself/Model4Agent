# Image4Agent 文件工具授權通知

Model4Agent 圖片文件橋接與 Pdf4Agent 文件介面依 MIT 授權。模型與推論程式各自適用上游授權，選用包由使用者個別下載，並保留各自的授權全文與來源說明。

- 印刷辨識使用 Tesseract.js、Tesseract.js-core 與 tessdata_fast，採 Apache-2.0 及其原生依賴的各別授權。瀏覽器包裝器直接隨本機程式封裝。程式將經驗證的引擎和載入器組合為獨立工作執行緒。詳見 `licenses/PRINT.zh-TW.md`、`licenses/ocr.json` 和 `licenses/vendor/licenses/ocr/`，模型包內另有相同的原文通知。
- PP-OCRv6 模型採 Apache-2.0。GLM-OCR 與其 ONNX 版採 MIT。程式在記憶體中把原包的 ORT 載入函式及已選的模型執行程式接到同一工作執行緒。沒有變更已發布的權重與模型包。ONNX Runtime Web 加速資源和通知見 `licenses/model-notices/`、`licenses/document-engines.md`。
- 翻譯使用 Mozilla Firefox Translations 與 Bergamot v0.6.0，依 MPL-2.0。對 Mozilla 載入器的修改沿用 MPL-2.0，原始碼與修改可由 `licenses/source/translation-worker.js`、`licenses/source/workers.js` 與 `licenses/source/build.mjs` 取得。翻譯包的 `runtime/bergamot-translator.js` 為原始載入器，`licenses/translation/` 內有 MPL-2.0 全文、授權及原始碼，字型依 SIL OFL 1.1。另可見 `licenses/model-notices/ort-ThirdPartyNotices.txt` 內的 MPL-2.0 全文。
- 保留上述通知、授權文字、適用的原始碼與取得方式。模型使用條件及第三方條款以各上游原文為準。上游來源與重建步驟見 `sources.json` 和 [Model4Agent 原始碼](https://github.com/forself/Model4Agent/tree/v1.8.0/image-docs)。
