import { COMMAND_EXAMPLES } from './intents.mjs';

type TensorLike = { tolist(): number[][] };
type Extractor = (text: string | string[], options: { pooling: string; normalize: boolean }) => Promise<TensorLike>;
type Progress = { status?: string; file?: string; loaded?: number; total?: number; progress?: number };
const MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
let extractor: Extractor | null = null;
let referenceVectors: number[][] = [];
let loading: Promise<void> | null = null;
const downloadFiles = new Map<string, { loaded: number; total: number }>();

function report(state: string, message: string, progress?: number) {
  self.postMessage({ type: 'status', status: { state, message, ...(progress === undefined ? {} : { progress }) } });
}

async function loadModel() {
  if (extractor && referenceVectors.length) return;
  if (loading) return loading;
  loading = (async () => {
    report('loading', 'Comprobando la IA local del notebook…', 0);
    const manifestResponse = await fetch('/models/lignia-model.json', { cache: 'no-cache' });
    if (!manifestResponse.ok) throw new Error('Faltan los archivos de IA local. Ejecuta node scripts/prepare-model.mjs antes de iniciar.');
    const manifest = await manifestResponse.json();
    if (manifest.model !== MODEL || manifest.dtype !== 'q8' || !Array.isArray(manifest.runtime)) {
      throw new Error('La preparación del modelo local no es válida.');
    }
    const { env, pipeline } = await import('@huggingface/transformers');
    env.allowLocalModels = true;
    env.allowRemoteModels = false;
    env.localModelPath = '/models/';
    // CacheStorage is a secure-context API: it is absent on ordinary HTTP LAN
    // origins even though it exists on the trusted localhost origin.
    const canCache = self.isSecureContext && typeof caches !== 'undefined';
    env.useBrowserCache = canCache;
    env.useWasmCache = canCache;
    // A single WASM thread works on regular HTTP LAN origins without SharedArrayBuffer.
    if (env.backends.onnx.wasm) {
      env.backends.onnx.wasm.numThreads = 1;
      env.backends.onnx.wasm.proxy = false;
      // Preserve the library's Safari-compatible factory selection, but serve both
      // the JS factory and its matching binary from this notebook's origin.
      const defaults = env.backends.onnx.wasm.wasmPaths;
      const selected = typeof defaults === 'object' && defaults.mjs ? String(defaults.mjs).split('/').pop() : 'ort-wasm-simd-threaded.asyncify.mjs';
      const factory = selected === 'ort-wasm-simd-threaded.mjs' ? selected : 'ort-wasm-simd-threaded.asyncify.mjs';
      env.backends.onnx.wasm.wasmPaths = {
        mjs: new URL(`/wasm/${factory}`, self.location.origin).href,
        wasm: new URL(`/wasm/${factory.replace('.mjs', '.wasm')}`, self.location.origin).href,
      };
    }
    report('loading', 'Cargando IA desde el notebook por la red local…', 0);
    extractor = await pipeline('feature-extraction', MODEL, {
      device: 'wasm',
      dtype: 'q8',
      progress_callback: (event: Progress) => {
        if (event.status === 'progress' && event.file && event.total) {
          downloadFiles.set(event.file, { loaded: event.loaded ?? 0, total: event.total });
          const files = [...downloadFiles.values()];
          const loaded = files.reduce((sum, f) => sum + f.loaded, 0);
          const total = files.reduce((sum, f) => sum + f.total, 0);
          const pct = Math.min(94, Math.round(loaded / Math.max(1, total) * 94));
          report('loading', `Cargando IA desde el notebook · ${Math.round(loaded / 1_000_000)} MB`, pct);
        }
      },
    }) as unknown as Extractor;
    report('loading', 'Preparando el vocabulario de Lignia…', 96);
    // Reference embeddings stay in this worker; requests are processed locally.
    referenceVectors = [];
    for (let i = 0; i < COMMAND_EXAMPLES.length; i += 4) {
      const tensor = await extractor(COMMAND_EXAMPLES.slice(i, i + 4).map(item => item.text), { pooling: 'mean', normalize: true });
      referenceVectors.push(...tensor.tolist());
    }
    report('ready', 'IA multilingüe activa · procesa en este navegador', 100);
  })().catch((error) => {
    extractor = null;
    referenceVectors = [];
    const reason = error instanceof Error ? error.message : String(error);
    console.error('[Lignia browser AI]', error);
    report('fallback', `No se pudo cargar la IA: ${reason}. Los comandos de la demo siguen listos.`);
    throw error;
  }).finally(() => { loading = null; });
  return loading;
}

function dot(a: number[], b: number[]) {
  let value = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) value += a[i] * b[i];
  return value;
}

async function classify(text: string) {
  await loadModel();
  if (!extractor) throw new Error('Modelo no disponible');
  const tensor = await extractor(text, { pooling: 'mean', normalize: true });
  const query = tensor.tolist()[0];
  const scores = new Map<string, number>();
  COMMAND_EXAMPLES.forEach((example, index) => {
    const similarity = dot(query, referenceVectors[index]);
    scores.set(example.intent, Math.max(scores.get(example.intent) ?? -1, similarity));
  });
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [intent, score] = ranked[0];
  const margin = score - ranked[1][1];
  // Reject uncertain matches rather than silently changing a canvas.
  return { intent: score >= 0.50 && margin >= 0.035 ? intent : null, score, margin };
}

let queue = Promise.resolve();
self.onmessage = (event: MessageEvent) => {
  const data = event.data;
  queue = queue.then(async () => {
    try {
      if (data.type === 'warmup') {
        await loadModel();
        self.postMessage({ type: 'result', id: data.id, ready: true });
      } else if (data.type === 'classify') {
        const result = await classify(String(data.text).slice(0, 1200));
        self.postMessage({ type: 'result', id: data.id, ...result });
      }
    } catch (error) {
      self.postMessage({ type: 'error', id: data.id, message: error instanceof Error ? error.message : 'Error del modelo' });
    }
  });
};
