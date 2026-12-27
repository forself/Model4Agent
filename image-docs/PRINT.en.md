# Printed text recognition pack

Use this original ZIP in Model4Agent or Image4Agent for English, Traditional Chinese or Japanese. The application verifies the complete archive before opening the selected language and local engine. User images stay on the device.

## Licenses and sources

- Tesseract.js 6.0.1 and Tesseract.js-core 6.1.2 use Apache-2.0. Native libraries in the core have their own terms. The tessdata_fast 4.1.0 eng, chi_tra and jpn language data are gzip-compressed without retraining. The assets come from the audited Pdf4Agent distribution. See `licenses/ocr.json` for source links, versions and SHA-256 digests.
- The external WASM loaders retain the original bytes under the .wasm.js names expected by Tesseract.js. The host assembles a local worker, selected core and language data in memory. Native submodule revisions identify the upstream sources and do not attest to an independently reproduced binary.
- Redistribute the upstream license texts, attributions and patent notices in `vendor/licenses/ocr/` with this pack. They cover the JavaScript dependencies and the native Leptonica, Tesseract, GIF, JPEG, PNG, TIFF, WebP, openlibm, zlib, Emscripten and musl dependencies. The Model4Agent and Pdf4Agent pack tools and integration code use MIT. See `licenses/`.
