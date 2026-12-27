# Model4Agent

[模型管理中心](https://forself.github.io/Model4Agent/) · [下載主程式](https://github.com/forself/Model4Agent/releases/latest/download/Model4Agent.zip) · [發行檔與 SHA-256](https://github.com/forself/Model4Agent/releases/latest) · [中英文授權通知](THIRD_PARTY_NOTICES.md)

在瀏覽器本機選用影像處理、文件問答、語意向量和重排模型。主程式是純靜態網頁，解壓後直接開啟 index.html。推論在本機執行，無須伺服器、Node.js、帳號或 API 金鑰。使用者輸入與模型不寫入瀏覽器資料庫。

## 1.8.0 圖片編輯模型 / Image editor packs

在「圖片辨識、翻譯與修補」選擇所需模型，保留 ZIP，使用「驗證本機模型 ZIP」比對 SHA-256。開啟 [Image4Agent](https://bricks4agent.japaneast.cloudapp.azure.com/Image4Agent/) 的「圖片 OCR」或「移除物件」並選擇同一份檔案。分頁之間不會自動傳送圖片和模型。離線使用前，請將應用程式與模型下載到本機，僅解壓應用程式。

- [印刷文字辨識](https://github.com/forself/Model4Agent/releases/download/v1.8.0/Model4Agent-Tesseract.zip) 使用 Tesseract，在 CPU 執行繁中、英文或日文辨識。
- [智慧修補](https://github.com/forself/Model4Agent/releases/download/v1.8.0/Model4Agent-inpaint-1.8.0.zip) 使用自製合成樣本訓練的小型模型，依遮罩和周邊紋理修補。可選 WebGPU 或 CPU。無法重建真實遮擋內容，較大物件或複雜背景可能有接縫。
- PP-OCRv6、GLM-OCR、翻譯沿用 [既有版本與驗證值](engines/registry.json)。GLM 需要較多記憶體，低效能裝置上建議先試 PP。敏感模式只接受本機檔案。

The image catalog lists the shared print OCR, handwriting, translation and inpainting packages. Select an intact ZIP to check its digest, then open the same file in Image4Agent. No user image is sent to the catalog. Keep the original notices and source files for redistribution. See [image bridge notices](image-docs/NOTICES.en.md) and [inpainting notices](inpaint/NOTICES.md).

## 1.7.2 模型載入與錯誤診斷

網站讀取加速檔與文件引擎時，短暫載入錯誤可在等候 350 毫秒後重試一次。網址、來源和原有完整性要求都不變。直接開啟 index.html 使用本機檔案，無須網路服務。離線使用前請先備妥選配的原始 ZIP。更換運算裝置後，重新載入模型讓選擇生效。

| 類別 | 可確認的階段 | 無法繼續時 |
|---|---|---|
| Qwen 0.5B、1.5B、MiniLM、mMARCO | 加速檔、裝置、執行緒、模型初始化、GPU 派工與推論 | 使用已驗證模型在 CPU 重試，清除未完成的回答 |
| 七款影像模型 | 加速資源取得與校驗、WebGPU 初始化、處理階段 | 使用原始圖片在 CPU 重算 |
| OCR、掃描和翻譯 | 共用引擎、工作執行緒、模型與加速資源 | 可使用 CPU 的運算會回退，缺少必要的主程式或模型會提示錯誤 |
| Ollama、LM Studio | 使用者主動讀取本機模型清單 | 暫時性網路或 502、503、504 錯誤重試一次 |

診斷為固定代碼。Model4Agent.backend(kind) 顯示實際後端、reason、選用的 detail 與 resourceRetried。可從瀏覽器主控台使用 Model4Agent.backend('llm') 查看。取消和卸載不觸發後續重試。持續出錯請核對離線包是否完整，或重新整理網站後載入原始模型。外部服務的問答與商用 API 請求不自動重送，不自動切換服務，敏感模式維持禁止外傳。

Online accelerator and document resource loading can retry once after 350 ms with the same origin and integrity requirements. The shared runtime reports bounded stage codes for local inference and falls back to CPU when possible. Only explicit, read-only local model discovery can retry transient connection failures. No chat, cloud prompt or document submission is replayed.

## 1.7.1 首次載入與回退

線上選擇 WebGPU 時，若瀏覽器回報加速指令碼載入失敗，等候 350 毫秒後僅向同一個網址重試一次，兩次使用相同的 SRI 指紋。載入時間與 GPU 初始化預算分開。缺少 GPU、驗證解壓後的內容失敗、執行失敗或超時會在本機切回 CPU。取消或卸載會阻止後續重試。file:// 模式只使用本機檔案，原有模型 ZIP 仍相容。

可透過 Model4Agent.backend('embedding') 讀取實際裝置。resourceRetried 為 true 表示曾重試資源載入。reason 可以區分 gpu-resource（瀏覽器拒絕或無法載入，可能包含網路或 SRI）、gpu-integrity（解碼或指紋不符）、gpu-adapter、gpu-device、gpu-worker、gpu-session、gpu-lost、gpu-validation、gpu-run 及不同階段的逾時。瀏覽器不會透過 script.onerror 揭露實際的網路或 SRI 錯誤。診斷只使用固定代碼，不記錄文件內容或原始錯誤。

The same-origin script is retried once after an HTTP(S) script load error, with the original integrity pin. Decoding, digest and GPU failures retain the local CPU fallback. Offline file access never retries over the network. The optional resourceRetried flag and fixed stage codes describe the selected backend without logging user content.

## 文件模型的運算裝置

Model4Agent、Knowledge4Agent 1.5.2 和 Pdf4Agent 1.32.2 共用本機推論引擎。開啟 index.html，在載入 ZIP 前選擇「自動選擇運算裝置」、「優先使用 WebGPU」或「只使用 CPU」。選項於下次載入套用，已載入清單會顯示實際裝置。沿用原版模型 ZIP，無須重新下載。以檔案開啟時請解壓完整主程式並保留相鄰檔案。線上使用 HTTPS 或 localhost。

| 工作 | 自動模式 | 原因 |
| --- | --- | --- |
| Qwen2.5 0.5B、1.5B | 支援 shader-f16 時嘗試 WebGPU | 首次預熱較慢，多次本機問答較快 |
| MiniLM 向量、mMARCO 重排 | CPU | 量化模型處理短文字時會頻繁在 CPU 和 GPU 之間傳輸 |
| PP-OCRv6 | 已知少於 16 頁且總像素低於 300 萬時選 CPU，其他情形嘗試 GPU | 此門檻為實測估計，單張可能因啟動成本變慢 |
| GLM-OCR | 優先 WebGPU，失敗以相同 Q4 權重在 CPU 執行 | CPU 耗時與記憶體需求仍高 |
| Tesseract | CPU | 原版為 WebAssembly |
| 六向翻譯 | CPU | 可手選 WebGPU 混合運算，需 WebAssembly JSPI，短文可能全程使用 CPU |

本機問答將原模型包驗證完畢後才會按需載入同站或相鄰的 qwen-accelerator.js 或 semantic-accelerator.js。無硬體、初始化或運算失敗時會清除未完成的串流文字，再用原始模型重試。取消、卸載或模型 ZIP 校驗失敗不會重跑。WebGPU 包含 CPU 混合運算，不保證輸出逐字相同。無法在作業系統關閉分頁後繼續重試。敏感模式及雲端傳輸確認規則維持原樣。

~~~js
await Model4Agent.load(file, { backend: 'auto' }) // auto | gpu | cpu
const result = await Model4Agent.embed(['差旅申請規則'])
console.log(Model4Agent.backend('embedding')) // requested, backend, reason
Model4Agent.unload('embedding')
~~~

範例使用 MiniLM 模型 ZIP。OCR 與翻譯的呼叫方式見[文件引擎](engines/README.md)和[授權及修改說明](engines/NOTICES.md)。建置可執行 npm ci、npm run build，另可使用 npm run test:text-gpu 和 npm run test:document-gpu 測試回退。一般使用者不需安裝 Node.js。

## 1.6.0 影像 WebGPU 加速

Image4Agent 0.5.0 與本頁使用相同的 Model4Agent 影像引擎和 Bricks4Agent 選單。七個影像模型 ZIP 都可沿用。解壓主程式後請保留 vision 目錄，直接開啟 index.html。支援完整本機檔案存取的瀏覽器可以斷網操作。線上版需要 HTTPS 或 localhost。

- **自動**會先檢查裝置支援。MODNet 在測試顯卡上較慢，因此預設使用 CPU。瀏覽器回報記憶體不超過 4 GiB 時，BiRefNet Lite 512、PP-Matting 和 Swin-UNet Photo 也優先使用 CPU。
- **優先 WebGPU**會嘗試顯卡，部分運算仍由 CPU 執行。首次使用會載入同站或本機的 vision/accelerator.js，編譯與記憶體需求可能使單張處理更慢。BiRefNet 在不支援 shader-f16 的設備上需要額外空間展開單精度權重。
- **僅 CPU**使用模型 ZIP 內原有的單執行緒 WebAssembly SIMD 引擎。變更模式會卸載模型，請再選一次原 ZIP。

面板顯示實際運算方式、載入和推論時間。顯卡啟動、載入或推論失敗、裝置中斷或逾時，會以驗證過的原始資料改用 CPU。使用者取消或模型完整性不符不重試。若系統因資源不足關閉分頁，網頁無法自動復原。影像不會送往遠端推論。

有關共用程式、建置、CPU 回退測試和各模型指紋，請見[影像開發說明](vision/README.md)及[雙語授權](THIRD_PARTY_NOTICES.md)。

## 1.5.0 物件去背

在「影像 AI」選「物件去背」。預設 U²-NetP 適合手機或批次處理。遇到複雜輪廓，可選 BiRefNet Lite 512 省記憶體版，再按「下載 ZIP」。這款模型以 512 × 512 推論，將遮罩還原到輸入尺寸，保留已透明的區域。運算比 U²-NetP 慢，仍需數百 MiB 記憶體。請先試單張，記憶體不足時可改用 U²-NetP。切換後須載入對應的原始模型 ZIP。

## 1.4.1 文件四角偵測

修正自動裁切切掉行尾文字的問題。偵測程式會沿各邊往外找紙張邊緣。若邊界外可能還有印刷文字，就回報找不到紙張，由使用端保留整張照片並提示。此修正只更新 engines/js/scan-detector.js，供 Pdf4Agent 匯入。模型、權重與模型包沿用原版本。本次發行保留此修正。

Corner detection no longer cuts off the ends of printed lines. It follows each side out to the paper edge and reports no paper when print may lie beyond a side, so the host keeps the whole photo and warns. Only engines/js/scan-detector.js changes. Models and packs are unchanged. This fix is included in the current release.

## 影像 AI 與離線模型包

由 Model4Agent 維護影像模型清單、推論程式與載入面板。主程式不含權重。在「影像 AI」先選用途，再從模型選單選擇型號。若只有一款，直接下載該 ZIP。需要多款時，分別下載各自的 ZIP，保持壓縮狀態。回到此頁按「載入模型 ZIP」核對與載入，再按「選圖試跑」。模型中心會將輸入縮至長邊最多 256 px，方便先在手機上確認相容性。敏感模式隱藏下載連結。

| 影像模型 | 主要用途 | 獨立 ZIP | 權重授權 |
| --- | --- | ---: | --- |
| MODNet INT8 | 輕量人像去背 | [21.0 MiB](https://github.com/forself/Model4Agent/releases/download/v1.3.0/Model4Agent-modnet-1.3.0.zip) | Apache-2.0 |
| PP-MattingV2 | 人像去背，優先考量速度 | [48.8 MiB](https://github.com/forself/Model4Agent/releases/download/v1.4.0/Model4Agent-ppmatting-v2-1.4.0.zip) | Apache-2.0 |
| PP-Matting | 人像去背，優先考量邊緣細節 | [108.5 MiB](https://github.com/forself/Model4Agent/releases/download/v1.4.0/Model4Agent-ppmatting-1.4.0.zip) | Apache-2.0 |
| U²-NetP | 一般物件去背 | [19.0 MiB](https://github.com/forself/Model4Agent/releases/download/v1.3.0/Model4Agent-u2netp-1.3.0.zip) | Apache-2.0 |
| BiRefNet Lite 512 | 精細物件去背，省記憶體版 | [104.5 MiB](https://github.com/forself/Model4Agent/releases/download/v1.5.0/Model4Agent-birefnet-lite-512-1.5.0.zip) | MIT |
| waifu2x CUnet | 插畫 2×、兩次 2× 放大與三級降噪 | [34.4 MiB](https://github.com/forself/Model4Agent/releases/download/v1.3.0/Model4Agent-waifu2x-1.3.0.zip) | MIT |
| Swin-UNet Photo | 照片原生 2×、4× 放大與三級降噪 | [104.8 MiB](https://github.com/forself/Model4Agent/releases/download/v1.4.0/Model4Agent-swin-photo-1.4.0.zip) | MIT |

[Image4Agent](https://bricks4agent.japaneast.cloudapp.azure.com/Image4Agent/) 的「去背換底」及「放大與降噪」可載入相同 ZIP。每個分頁獨立選檔，影像全程在本機處理。切換檔案或取消運算會卸載先前的影像模型。選錯檔案時請重新選檔，不要自行修改或重新壓縮 ZIP。

每包包含單執行緒 WebAssembly SIMD 推論引擎、授權原文與[中英文通知](vision/NOTICES.md)。1.3.0 和 1.4.0 的六個原始 ZIP 均可直接沿用。waifu2x CUnet 適合插畫，4 倍放大由兩次 2 倍推論完成。Swin-UNet Photo 使用獨立照片權重及原生 4 倍模型。下載量與記憶體需求不同，手機請先試較輕量的包。去背可能漏掉配件，放大或降噪可能改變文字和紋理，請核對結果。權重使用條件不延伸至訓練資料或使用者的圖片。

### Image models for offline use

Choose a task and model. All six v1.3.0 and v1.4.0 ZIPs still work. Under object removal, U²-NetP remains the lightweight default. For fine contours choose the optional memory-efficient BiRefNet Lite 512 and load its intact ZIP. It takes longer than U²-NetP and still needs several hundred MiB of memory. Try one picture first. PP-MattingV2 prioritizes speed, PP-Matting targets finer portrait edges, and Swin-UNet Photo offers native 2× and 4× enlargement plus three denoising levels. Download only the ZIP you need and keep it intact. In the image section of Model4Agent or Image4Agent, select the local ZIP to validate its SHA-256 and start a browser worker. Each tab opens its own file. No model or photo is uploaded or stored. The controller supports portrait and object segmentation, tiled enlargement and denoising. For details see the [API and rebuild instructions](vision/README.md) and [license notices](vision/NOTICES.md).

## 1.2.1 啟動與載入

主頁開啟時只讀取一份樣式表、Bricks4Agent 元件和主程式。先為連線面板和模型清單預留空間，避免試跑表單及說明在載入時突然移動。僅在使用者選擇檔案後才載入模型。共用 API 1.7.0 保留既有模型包及呼叫方式。

開發時修改程式或樣式後，以 `npm run build:startup` 重建 startup.css 與 startup.js。`npm run build` 也會重建、驗證來源及封裝。執行 `npm run test:startup` 可在 Chrome 與 Edge 的電腦、平板及手機模擬尺寸驗證本機 HTTP 及斷網檔案。使用 `-- --root 解壓資料夾` 改測已解壓的 ZIP。每組預設跑三次冷啟動，再將最後一份程式延遲 350 毫秒，記錄首次繪製、最大內容繪製、控制項完成及位移分數。

## 1.2.0 共用文件 AI

Knowledge4Agent 1.4.0 與 Pdf4Agent 1.31.0 使用同一份檢索、分類、相似度、排序及有來源的問答程式。Pdf4Agent 也匯入[印刷與手寫 OCR、繁中校正、翻譯、文件四角、書頁攤平及手部評分](engines/README.md)。使用者仍在原本的應用程式開啟文件。模型中心提供共用程式和模型選擇，沒有額外的文件上傳步驟。選配文件包的原始下載位置、大小和雜湊值見[登錄檔](engines/registry.json)。

網頁載入 retrieval.js 後，可在記憶體建立索引。下例回傳來源，在已載入本機語言模型時也會產生回答。

```js
const index = Model4AgentRetrieval.createIndex([
  {id: 'a', title: '規則', pages: ['借書期限為 14 天。']}
])
const result = await Model4AgentRetrieval.answer('借書期限為幾天？', {
  retrieve: index.retrieve, scope: {id: 'a'}, models: globalThis.Model4Agent
})
```

index.search、classify、related 和 retrieve 可獨立使用。外部問答需傳入已有逐次確認介面的 connection，並在 allowExternal 回呼即時檢查敏感狀態。預設禁止外部問答。持久化、刪除與來源導覽由使用端處理。

開發時執行 `npm run verify` 檢查檢索、引擎、授權和登錄檔。設定 PDF4AGENT_PACKS 為選配包資料夾可逐包核對。舊版 Qwen 的建置來源已移至此處，使用 `npm run build:legacy -- 原始檔.gguf` 重建，產物須與原先的 1.1.0 模型包逐位元組相同。

## 1.1.0 新增的問答方式

預設「瀏覽器離線」。也可以選用本機 Ollama 或 LM Studio，以及透過選用中繼使用 OpenAI、Anthropic、Google Gemini 和 DeepSeek。混合模式可先用本機向量與重排模型篩選原文。外傳前需要逐次確認完整請求，敏感模式禁止查詢服務與送出內容。服務選單可手動修改模型代號。未進行確認就取消、關閉或切換至敏感模式，不會送出問題。

**[設定本機服務、配對與商用 API](CONNECT.md)**。如需使用中繼，另外安裝 Node.js 22 或更新版，在解壓資料夾執行 `node relay.mjs`，將本次配對碼填入可信頁面即可。商用金鑰僅在中繼端設定。瀏覽器離線功能仍可直接執行。主程式 1.3.0 的問答與檢索功能沿用 [1.0.0 模型發行檔](https://github.com/forself/Model4Agent/releases/tag/v1.0.0)，無須重新下載模型。

## 離線使用

1. 解壓主程式。開啟 index.html，按模型名稱查看需求、來源與 SHA-256，再按下載連結。進度由瀏覽器下載管理員顯示。若電腦離線，可從其他裝置複製下載好的檔案。
2. **保留完整的模型 ZIP**。按「載入模型 ZIP」選檔，檔案會自動配對到清單。核對、載入與初始化進度會在頁面上顯示。可以取消、卸載或更換同用途的模型。
3. 在「本機試跑」檢查回答或排名，或在 [Knowledge4Agent](https://forself.github.io/Knowledge4Agent/) 1.4.0、[Pdf4Agent](https://forself.github.io/Pdf4Agent/) 1.31.0 的「文件問答」載入同一組 ZIP。不同分頁各自載入，不共享文件、工作階段或金鑰。
4. 「卸載」會停止該模型工作執行緒，保留磁碟上的原始 ZIP。關閉分頁後需重新選檔。敏感文件請在整合端啟用敏感模式或開啟 index.html#private ，此時只顯示本機載入功能。檢查瀏覽器擴充程式與執行環境後再處理私人文件。

| 模型包 | 用途 | 大小 | 建議可用記憶體 |
|---|---|---:|---:|
| [Qwen2.5 0.5B Instruct](https://github.com/forself/Knowledge4Agent/releases/download/v1.1.0/Knowledge4Agent-Qwen.zip) | 短答，沿用舊包 | 478.5 MiB | 2 GiB |
| [Qwen2.5 1.5B Instruct](https://github.com/forself/Model4Agent/releases/download/v1.0.0/Model4Agent-Qwen15.zip) | 文件問答 | 1.05 GiB | 4 GiB |
| [Multilingual MiniLM](https://github.com/forself/Model4Agent/releases/download/v1.0.0/Model4Agent-MiniLM.zip) | 384 維向量 | 136.4 MiB | 1 GiB |
| [mMARCO mMiniLMv2](https://github.com/forself/Model4Agent/releases/download/v1.0.0/Model4Agent-mMARCO.zip) | 重排候選段落 | 144.2 MiB | 1 GiB |

需要支援 WebAssembly SIMD、Web Worker、Web Crypto 的新版桌面瀏覽器。手機需能將相鄰程式檔案一併開啟，且可能因記憶體限制而無法推論。預留量是估計值，同時載入會增加需求。每種用途最多同時執行一個模型，同用途換包時先釋放舊模型。包體大時下載及 CPU 推論耗時，模型越大未必越準確。

以合成退款期限問題在桌機 Chrome 斷網試跑一次，兩個 LLM 都答出七天，0.5B 與 1.5B 的回答時間分別約 3.7 和 9.9 秒。兩個檢索模型皆將正確段落排在第一。這是操作範例，不能推算一般準確率或其他硬體上的速度。請核對原文。

## 純前端引用

依序載入 catalog.js、manager.js，亦可使用內附的 Bricks4Agent、panel.js 與 panel.css。完整範例見 index.html 與 app.js。清單由版本固定的本機指令碼提供，不必跨網域讀取 JSON。每個模型 ZIP 包含其權重、執行引擎、說明與授權。載入前以每 8 MiB 的 SHA-256 比對所有位元組，執行前再核對 Worker 與 WASM。請從可信發行來源取得主程式。自行下載的任意 GGUF、ONNX 或改寫的 ZIP 不在支援清單內。

```js
const models = globalThis.Model4Agent;
const choices = models.catalog;
await models.load(file, {onProgress: console.log});
const vectors = await models.embed(['退款期限', '可於七天內申請退費。']);
const scores = await models.rank('何時能退款？', ['七天內可退費。', '週末不出貨。']);
const answer = await models.generate({system:'請依原文作答。', prompt:'原文為七天內可退費。期限多久？'});
models.unload();
```

上例的三個推論呼叫互相獨立，各需先用 load 選取相對應的 ZIP。可用 active('llm')、active('embedding')、active('reranker') 查看狀態，unload(kind) 只釋放指定用途。語意向量為單位向量，重排為原始模型分數，僅適合在相同問題下比較。每次最多 128 段。向量保留開頭 128 個詞元（含特殊符號），重排每組最多 512 詞元，問句最多 126 詞元。LLM 上下文為 2048 詞元，輸出最多 160 詞元。

## 連線介面整合

另載入 connection.css、providers.js 與 connection.js，將 bridge.html、bridge.js 與 providers.js 放在相同資料夾。使用 Model4AgentConnection.mount(container, {privateSession}) 掛載 Bricks4Agent 元件，用 generate({system,prompt},{signal}) 開啟確認視窗。關閉文件或問答時呼叫 reset() 清除配對和未送出的預覽。敏感模式請於掛載時傳入 privateSession: true。主頁的 connect-src 只允許 blob，連線頁面分離且固定只接觸三個本機端點。

## 重建與驗證

- 只在開發時使用 Node.js。執行 npm ci、npm test、npm run test:providers、npm run build。ZIP 包含原始碼與測試。npm run vendor:ui 由相鄰 Bricks4Agent 指定提交的公開元件入口重建，vendor/sources.json 記錄來源與檔案指紋。
- scripts/models.json 是模型設定。依 repo、revision、weight 從上游固定版本下載到 output/ 下的 local 相對位置，另將對應 tokenizer.json 放至 vocab 位置。npm run build:packs 在核對權重後建立各 ZIP、清單及指紋。舊版 0.5B 使用 scripts/qwen-original.json 固定的原始發行檔。更新版本時須重驗授權、權重、引擎與實際推論。
- npm run test:packs 在 Chrome 斷網實測，使用相鄰 Knowledge4Agent/dist/Knowledge4Agent-Qwen.zip 與本專案 dist/ 三個新包。可另加 -- --legacy 路徑、--browser msedge、--width 390、--root 解壓資料夾 或 --url 網站網址。測試使用合成資料，正式站載入後切斷連線再推論。
- [原始碼授權](LICENSE) · [選配包來源及修改說明](model-notices/README.md) · [授權稽核](scripts/verify.mjs)
