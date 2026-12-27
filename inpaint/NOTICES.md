# Model4Agent Inpaint 1.8.0

## 繁體中文

Copyright (c) 2026 Model4Agent contributors

影像修補程式、WebGPU 著色器、CPU 推論、合成訓練資料生成程式與訓練權重均為本專案原創，依 MIT 授權。商用與再散布請保留著作權聲明、完整 MIT 授權及免責聲明，原文見本包 LICENSE。模型不含其他發行者的模型權重、外部訓練資料、第三方函式庫、相片或範例圖。建立 ZIP 時使用的 JSZip 未打包於執行檔內。

權重由 train.mjs 的固定亂數種子產生，使用 16,384 個程序合成遮擋樣本訓練。推論僅在瀏覽器內使用使用者選取區域周圍的可見影像，預測修補方向並搜尋可重複的紋理。不會將使用者圖片加入訓練資料或傳送到遠端。修補結果是推估的內容，不能還原被遮住的真實原物。輸入圖片及其權利由各自權利人保有。

## English

Copyright (c) 2026 Model4Agent contributors

The image repair code, WebGPU shader, CPU implementation, synthetic training generator and learned weights are original works of this project under the MIT License. Commercial use and redistribution are permitted subject to the copyright notice, permission notice and disclaimer in LICENSE. The pack includes no third-party weights, external training datasets, runtime libraries, photographs or sample images. The JSZip build tool is not bundled.

The weights were trained by train.mjs using a fixed seed and 16,384 procedurally generated occlusions. During inference the browser uses visible image context to estimate directional repairs and search for recurring textures. User images are never used to update the training set or sent to remote services. Reconstructed content is an estimate, not proof of what was originally hidden. Input images remain subject to the rights of their respective owners.
