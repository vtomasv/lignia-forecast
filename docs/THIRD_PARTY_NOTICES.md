# Componentes de terceros

Esta demo incluye copias locales de un modelo de embeddings y de los motores que lo ejecutan en el navegador. No se modificaron sus pesos ni sus archivos de ejecución. Las acciones y respuestas de Lignia son código propio de la demo.

## Modelo multilingüe

- **Modelo original:** `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`, entrenado por Sentence Transformers. Autores del trabajo Sentence-BERT: Nils Reimers e Iryna Gurevych.
- **Copia ONNX:** conversión para Transformers.js publicada por Xenova, revisión `2c4055b12046f11709e9df2c122e59ffbdc2f900`. Se distribuyen `config.json`, `tokenizer_config.json`, `tokenizer.json` y `onnx/model_quantized.onnx` sin cambios.
- **Licencia:** Apache License 2.0, declarada en la ficha oficial del modelo original. La ficha de Xenova identifica expresamente ese modelo como su origen; no declara una licencia diferente.
- **Texto completo:** [public/models/license.txt](../public/models/license.txt), disponible en la app en `/models/license.txt`.
- **Fuentes:** [ficha original y licencia](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2), [ficha de la conversión ONNX](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2), [revisión distribuida](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/tree/2c4055b12046f11709e9df2c122e59ffbdc2f900).

La revisión fija, los tamaños y los hashes SHA256 se incluyen en [scripts/prepare-model.mjs](../scripts/prepare-model.mjs). Al ejecutar `npm run prepare:ai`, se genera localmente `public/models/lignia-model.json` con el manifiesto de los activos preparados. La demo calcula similitud semántica sobre estos embeddings; las respuestas operacionales están preparadas y todos los datos de planta son simulados.

## ONNX Runtime Web

- **Proyecto:** ONNX Runtime, Microsoft Corporation y colaboradores.
- **Versión distribuida:** `1.31.0-dev.20260914-8d85527a0`, instalada como dependencia de Transformers.js. Los cuatro archivos de ejecución en `public/wasm/` son copias sin cambios del paquete instalado: fábricas `.mjs` y binarios `.wasm`, en variantes normal y asyncify.
- **Licencia:** MIT. Copyright (c) Microsoft Corporation. All rights reserved.
- **Texto completo:** [public/wasm/LICENSE.txt](../public/wasm/LICENSE.txt), disponible en `/wasm/LICENSE.txt`.
- **Avisos de dependencias incorporadas:** [public/wasm/ThirdPartyNotices.txt](../public/wasm/ThirdPartyNotices.txt), disponible en `/wasm/ThirdPartyNotices.txt`. Se conserva el archivo completo del proyecto oficial para la revisión correspondiente.
- **Fuentes:** [licencia oficial](https://github.com/microsoft/onnxruntime/blob/8d85527a0/LICENSE), [avisos oficiales](https://github.com/microsoft/onnxruntime/blob/8d85527a0/ThirdPartyNotices.txt).

## Transformers.js

La aplicación usa `@huggingface/transformers` versión `4.3.2`, de Hugging Face y colaboradores, bajo Apache License 2.0. El texto completo de esa licencia es el mismo incluido en `/models/license.txt`; el paquete original conserva además su archivo `LICENSE` en `node_modules/@huggingface/transformers/`.

Fuente: [repositorio oficial de Transformers.js](https://github.com/huggingface/transformers.js).
