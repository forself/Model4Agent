# Model4Agent Inpaint

[下載 1.8.0 模型 ZIP](https://github.com/forself/Model4Agent/releases/download/v1.8.0/Model4Agent-inpaint-1.8.0.zip) · [校驗檔](https://github.com/forself/Model4Agent/releases/download/v1.8.0/Model4Agent-inpaint-1.8.0.zip.sha256) · [中英文授權通知](NOTICES.md)

## 如何修補

1. 解壓縮 Image4Agent 主程式，保留模型 ZIP 原檔。用支援本機網頁的新版 Chrome 或 Edge 開啟 index.html，也可直接用網站。
2. 載入圖片，在修補工具標記要移除的物件。筆刷稍微蓋過物件和陰影，保留外圈乾淨背景。大面積或跨越多個物件時，分次小範圍處理。
3. 選取下載的 Model4Agent-inpaint-1.8.0.zip，執行智慧修補。確認結果後匯出。運算及圖片始終留在瀏覽器，關閉分頁後需重新選檔。
4. 在背景平坦、邊緣有延續性或紋理重複的照片上效果較佳。遮住臉部、文字、複雜交界或過大範圍時，可能有塗抹、重複、色塊及接縫。可復原、縮小選區或改用手動編輯。結果不能證明被遮蔽的實際內容。

## 整合與執行

以普通 script 載入 inpaint.js 或打包此檔。此客戶端不發送網路要求。只接受 SHA-256 符合內建目錄的完整模型 ZIP。所選 ZIP 包含訓練權重、CPU 及 WebGPU 推論引擎和授權。執行時需要安全來源（含支援 Web Crypto 的 file://）、Canvas 2D、Blob Worker，內容安全政策須允許 worker-src blob:。無需 Node.js、網路或 API 金鑰。

```js
const repair = globalThis.Model4AgentInpaint;
const {url, archive, sha256, bytes} = repair.catalog[0];
const controller = new AbortController();
const options = {
  backend: 'auto', signal: controller.signal,
  onProgress(percent, stage) { console.log(stage, percent); }
};
await repair.load(selectedZipFile, options);
const resultCanvas = await repair.run(sourceCanvas, maskCanvas, options);
console.log(repair.backend, repair.fallback);
repair.unload();
```

- 輸入為同尺寸 canvas，最多 1,600 萬像素。輸出新 canvas，輸入不會被更動。畫布需可讀取像素。
- maskMode 預設 auto。透明底以不透明度大於零的像素為選區。整張不透明則用亮度大於 127 的像素。可指定 alpha 或 luminance。無選區或選滿全圖會拒絕執行。
- backend 可用 auto、webgpu（亦接受 gpu）或 cpu。無 WebGPU、軟體轉譯、裝置失效或工作程序失敗時，會自動重試 CPU。以執行後的 backend 判斷實際模式。fallback 會顯示回退原因。GPU 效能依裝置和面積而異。
- 各自的載入及運算進度為 0 到 100。一次只接受一件工作。取消可呼叫 controller.abort() 或 repair.unload()。取消或卸載後請重新載入 ZIP。
- 重新發布須保留 [MIT](LICENSE) 及 [中英文通知](NOTICES.md)。

## 方法與驗證

這個專用小模型從合成色面、斜線、明暗交界、漸層及紋理學習修補方向。每個選區像素取得四對相反方向的可見樣本。共享神經網路以八項特徵、十二個隱藏單元和 softmax 估計各方向的權重，結合上下文生成 RGB 及透明度。最後在同一圖片的可見區比對邊界與覆蓋範圍。重複紋理有相符來源時，會融合該區域。WebGPU 負責尋找方向樣本與神經推論，距離計算與紋理搜尋由 Worker 中的 CPU 執行。

固定亂數種子 18461179。16,384 個程序合成樣本用於訓練，另以 2,048 個留出樣本評估。相同方向樣本的 RGB 均方誤差從等權平均的 0.01118551 降至 0.00857720。這是合成單點測試，不能據此推算實拍照片準確率。測試圖片不會進入訓練集或離線包。

在 Model4Agent 根目錄以開發環境執行下列命令。模型已隨原始碼提供，除非要重新訓練，無須重建 model.json。--vendor 會同步相鄰 Image4Agent/vendor/inpaint 內的三個檔案。--check 只讀取比對。

```sh
node inpaint/train.mjs --check
node inpaint/build.mjs --vendor
node inpaint/build.mjs --check --vendor
node inpaint/test.mjs chrome
node inpaint/test.mjs msedge --vendor --gpu
node inpaint/test.mjs chrome --without-gpu
```

測試涵蓋篡改包拒絕、不同遮罩、執行中取消、保留選區外的像素、不同填色不影響結果、CPU 與 WebGPU 差異及 GPU 失敗後重試。--gpu 需實體支援。可用 --photo local.png 加入本機照片，以已知原圖對照被覆蓋後的區域。--badge 參數專供 [scikit-image 的 512×512 太空人公開領域樣本](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut)。這項測試只檢查紫色徽章是否移除和外圍像素是否保留。所有測試紀錄與預覽均留在 output/inpaint。

## English

Keep the model ZIP intact. Open the extracted Image4Agent application in a current offline-capable browser, mark a small object with some surrounding margin, select the ZIP and run smart repair. Inspect the result before saving. This method predicts local structure and repeating textures. It cannot recover authentic hidden details. Complex occlusions may leave artifacts.

The browser checks the entire ZIP before starting a local worker. WebGPU runs directional sampling and neural inference when available. Initialization or inference failures retry on the CPU. No server, account, network connection or Node.js installation is required at runtime. See [NOTICES.md](NOTICES.md) for training provenance and redistribution terms.
