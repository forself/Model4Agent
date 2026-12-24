# Model4Agent Vision · 授權聲明 / Licensing notices

## 繁體中文

影像模型由使用者自行下載。各包實際收錄的檔案、權重來源與 SHA-256 見包內 manifest.json。請在瀏覽器中選取原始 ZIP，不要解壓再壓縮。程式先驗證完整 ZIP，再於本機執行。影像不需傳到模型發行站。若要轉散布，請一併保留著作權、授權原文、變更說明與免責聲明。

- **人像去背**採用 [MODNet](https://github.com/ZHKKKe/MODNet)（Zhang 等人，*Is a Green Screen Really Necessary for Real-Time Portrait Matting?*），權重依 Apache-2.0 發行。收錄 [Xenova 的量化 ONNX 版本](https://huggingface.co/Xenova/modnet/tree/fa2fa546052fba4c08921230a26cc69a333fca12/onnx)。轉檔與量化由上游完成。未收錄原專案範例影像、GIF 或訓練資料。
- **一般物件去背**採用 [U²-NetP](https://github.com/xuebinqin/U-2-Net)（Qin 等人，*U²-Net: Going Deeper with Nested U-Structure for Salient Object Detection*），收錄 [rembg 所發行的 ONNX](https://github.com/danielgatis/rembg/releases/tag/v0.0.0)。[原作者說明](https://github.com/xuebinqin/U-2-Net/issues/208)程式與釋出的權重均適用 Apache-2.0。rembg 的 MIT 原文附於 rembg-MIT.txt。權重授權不涵蓋 DUTS 等訓練資料。包內沒有這些資料，也不授予其使用權。若另行使用資料集，請另查適用條款。
- **影像增強**採用 nagadomi 的 [nunif / waifu2x](https://github.com/nagadomi/nunif/tree/master/waifu2x) 官方 [20250502 ONNX 釋出版](https://github.com/nagadomi/nunif/releases/tag/0.0.0)，取用 cunet/art 下的 scale2x 與 noise1、noise2、noise3。模型針對插畫，照片細節可能改變。4 倍放大執行兩次 2 倍推論。[作者確認](https://github.com/nagadomi/nunif/discussions/751)此處模型沿用專案 MIT 授權。原文見 nunif-MIT.txt。
- **執行引擎**為 Microsoft [ONNX Runtime Web 1.31.1](https://github.com/microsoft/onnxruntime/tree/v1.31.1)（MIT）。JavaScript 以 esbuild 與本專案的 worker 合併並壓縮，WebAssembly 與上述各 ONNX 檔均按各自上游的發布版本原樣收錄。請保留 ort-MIT.txt、ort-ThirdPartyNotices.txt 及包內相依授權文件。
- 本專案原始程式採 MIT。MIT、Apache-2.0 允許依其條件商用與散布，第三方各自的授權及免責條款仍有效。實際影像或資料集的權利由各自權利人保有。

## English

These are optional downloads. Each ZIP lists the included files, upstream weight sources and SHA-256s in manifest.json. Select the original ZIP without repacking it. The browser verifies the full archive before executing it locally. Images need not be sent to any model publisher. Preserve copyrights, original license texts, modification notices and disclaimers on redistribution.

- **Portrait matting** uses [MODNet](https://github.com/ZHKKKe/MODNet) by Zhang et al., *Is a Green Screen Really Necessary for Real-Time Portrait Matting?* We ship [Xenova’s quantized ONNX export](https://huggingface.co/Xenova/modnet/tree/fa2fa546052fba4c08921230a26cc69a333fca12/onnx) under Apache-2.0. Conversion and quantization were performed upstream. Documentation images, GIFs and training data are excluded.
- **Object segmentation** uses [U²-NetP](https://github.com/xuebinqin/U-2-Net) by Qin et al., *U²-Net: Going Deeper with Nested U-Structure for Salient Object Detection*. The ONNX export comes from [rembg](https://github.com/danielgatis/rembg/releases/tag/v0.0.0). The [authors confirm](https://github.com/xuebinqin/U-2-Net/issues/208) that released code and weights share Apache-2.0. The rembg MIT notice is included in rembg-MIT.txt. Training datasets such as DUTS are excluded. No rights to them are granted. Check their respective terms if using them separately.
- **Enhancement** uses nagadomi's [nunif / waifu2x](https://github.com/nagadomi/nunif/tree/master/waifu2x), [official 20250502 ONNX release](https://github.com/nagadomi/nunif/releases/tag/0.0.0). The cunet/art models scale2x, noise1, noise2 and noise3 target illustrations and can alter photographic details. A 4× operation performs two 2× passes. The [author confirms](https://github.com/nagadomi/nunif/discussions/751) the repository's MIT license covers these models. See nunif-MIT.txt.
- **Runtime** uses Microsoft [ONNX Runtime Web 1.31.1](https://github.com/microsoft/onnxruntime/tree/v1.31.1) (MIT). We bundle and minify JavaScript with our worker using esbuild. WebAssembly and ONNX files are unchanged from the listed distributions. Keep ort-MIT.txt, ort-ThirdPartyNotices.txt and all accompanying dependency notices.
- Original Model4Agent code is MIT. MIT and Apache-2.0 permit commercial use and redistribution under their respective terms. Third-party licenses and disclaimers continue to apply. Rights to images and datasets remain with their respective holders.
