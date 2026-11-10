import { createReadStream } from 'node:fs';
import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const model = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
const revision = '2c4055b12046f11709e9df2c122e59ffbdc2f900';
const modelRoot = join(root, 'public', 'models', model);
const cacheRoot = process.env.LIGNIA_MODEL_CACHE || join(tmpdir(), 'lignia-ai-models');
const offline = process.argv.includes('--offline');
const files = [
  { path: 'config.json', bytes: 673, sha256: '05b570bff786faa5c4604152aa16f19f77ed6dfc31e47dd0f3dd987078693ac7' },
  { path: 'tokenizer_config.json', bytes: 496, sha256: '3f5961b9ac86288cccdb97f32fb848d6187c78e1603958c53f3ea1f296b7d8a2' },
  { path: 'tokenizer.json', bytes: 17082913, sha256: 'b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441' },
  { path: 'onnx/model_quantized.onnx', bytes: 118308126, sha256: '66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc' },
];

async function digest(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

async function valid(path, expected) {
  try {
    if ((await stat(path)).size !== expected.bytes) return false;
    return await digest(path) === expected.sha256;
  } catch { return false; }
}

console.log('Preparando la IA para funcionar desde el notebook, sin internet durante la demo…');
for (const file of files) {
  const destination = join(modelRoot, file.path);
  await mkdir(dirname(destination), { recursive: true });
  if (await valid(destination, file)) {
    console.log(`  Listo: ${file.path}`);
    continue;
  }
  const cached = join(cacheRoot, model, file.path);
  if (await valid(cached, file)) {
    await copyFile(cached, destination);
    console.log(`  Copiado desde caché: ${file.path}`);
    continue;
  }
  if (offline) throw new Error(`Falta ${file.path}. Ejecuta node scripts/prepare-model.mjs una vez con internet.`);
  console.log(`  Descargando: ${file.path}`);
  const response = await fetch(`https://huggingface.co/${model}/resolve/${revision}/${file.path}`, { signal: AbortSignal.timeout(600_000) });
  if (!response.ok || !response.body) throw new Error(`No se pudo descargar ${file.path}: HTTP ${response.status}`);
  const temporary = `${destination}.part`;
  try {
    await pipeline(Readable.fromWeb(response.body), createWriteStream(temporary));
    if (!await valid(temporary, file)) throw new Error(`El archivo ${file.path} no coincide con la copia verificada.`);
    await rename(temporary, destination);
  } finally { await rm(temporary, { force: true }); }
}

const runtimeRoot = join(root, 'node_modules', 'onnxruntime-web');
const runtimePackage = JSON.parse(await readFile(join(runtimeRoot, 'package.json'), 'utf8'));
const wasmRoot = join(root, 'public', 'wasm');
await mkdir(wasmRoot, { recursive: true });
// Transformers.js selects asyncify by default and plain WASM on older Safari.
// Keep the two matching factories; WebGPU/JSEP and JSPI binaries are unnecessary.
const runtimeFiles = [
  'ort-wasm-simd-threaded.asyncify.mjs',
  'ort-wasm-simd-threaded.asyncify.wasm',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
];
const runtime = [];
for (const file of runtimeFiles) {
  const destination = join(wasmRoot, file);
  await copyFile(join(runtimeRoot, 'dist', file), destination);
  runtime.push({ path: `/wasm/${file}`, bytes: (await stat(destination)).size, sha256: await digest(destination) });
}
try { await copyFile(join(runtimeRoot, 'LICENSE'), join(wasmRoot, 'LICENSE.txt')); } catch { /* Some ORT packages omit this file. */ }

const manifest = {
  model,
  revision,
  source: `https://huggingface.co/${model}/tree/${revision}`,
  preparedAt: new Date().toISOString(),
  dtype: 'q8',
  modelBytes: files.reduce((sum, file) => sum + file.bytes, 0),
  files: files.map(file => ({ ...file, path: `/models/${model}/${file.path}` })),
  runtimeVersion: runtimePackage.version,
  runtime,
};
await writeFile(join(root, 'public', 'models', 'lignia-model.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`\nIA local lista: ${Math.round(manifest.modelBytes / 1_000_000)} MB de modelo y tokenizador + ${Math.round(runtime.reduce((sum, file) => sum + file.bytes, 0) / 1_000_000)} MB de motores compatibles.\nEl celular recibe estos archivos desde el notebook. No se consulta a un servicio de IA.\n`);
