import { buildResponse, parseExplicitIntent } from './intents.mjs';
import type { AgentContext, AgentResult, IntentCommand } from './intents.mjs';

export type { AgentContext, AgentResult } from './intents.mjs';
export type AgentStatus = {
  state: 'idle' | 'loading' | 'ready' | 'fallback';
  message: string;
  progress?: number;
};

let status: AgentStatus = { state: 'idle', message: 'Comandos listos · IA semántica opcional' };
const listeners = new Set<(status: AgentStatus) => void>();
let worker: Worker | null = null;
let sequence = 0;
let warmupPromise: Promise<AgentStatus> | null = null;
const pending = new Map<number, {
  resolve: (value: Record<string, unknown>) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}>();

export function getAgentStatus(): AgentStatus { return status; }

export function subscribeAgentStatus(listener: (status: AgentStatus) => void) {
  listeners.add(listener);
  listener(status);
  return () => { listeners.delete(listener); };
}

function setStatus(next: AgentStatus) {
  status = next;
  for (const listener of listeners) listener(next);
}

function resetWorker(reason: string) {
  worker?.terminate();
  worker = null;
  for (const request of pending.values()) {
    clearTimeout(request.timer);
    request.reject(new Error(reason));
  }
  pending.clear();
  setStatus({ state: 'fallback', message: reason });
}

function createWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./semantic.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent) => {
    const data = event.data;
    if (data.type === 'status') {
      setStatus(data.status as AgentStatus);
      return;
    }
    const request = pending.get(data.id);
    if (!request) return;
    clearTimeout(request.timer);
    pending.delete(data.id);
    if (data.type === 'error') {
      console.error('[Lignia browser AI]', data.message);
      request.reject(new Error(data.message));
    }
    else request.resolve(data);
  };
  worker.onerror = (event) => {
    console.error('[Lignia browser AI worker]', event.message);
    resetWorker(`IA no disponible: ${event.message || 'No se pudo iniciar el módulo del navegador'}. Los comandos de la demo siguen listos.`);
  };
  return worker;
}

function request(type: 'warmup' | 'classify', payload: Record<string, unknown>, timeout: number) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      if (type === 'warmup') resetWorker('La carga tardó demasiado · puedes reintentar; los comandos siguen listos');
      reject(new Error('Tiempo de espera agotado'));
    }, timeout);
    pending.set(id, { resolve, reject, timer });
    try { createWorker().postMessage({ id, type, ...payload }); }
    catch (error) {
      clearTimeout(timer);
      pending.delete(id);
      reject(error instanceof Error ? error : new Error('No se pudo iniciar la IA en este navegador'));
    }
  });
}

/** Called only after the user chooses to load the optional model from the notebook. */
export async function warmupAgent(onStatus?: (status: AgentStatus) => void): Promise<AgentStatus> {
  const unsubscribe = onStatus ? subscribeAgentStatus(onStatus) : undefined;
  try {
    if (status.state === 'ready') return status;
    if (!warmupPromise) {
      setStatus({ state: 'loading', message: 'Cargando IA multilingüe desde el notebook…', progress: 0 });
      warmupPromise = request('warmup', {}, 240_000)
        .then(() => status)
        .catch((error) => {
          console.error('[Lignia browser AI activation]', error);
          if (status.state !== 'fallback') resetWorker(`No se pudo cargar la IA: ${error instanceof Error ? error.message : String(error)}. Los comandos de la demo siguen listos.`);
          return status;
        })
        .finally(() => { warmupPromise = null; });
    }
    return await warmupPromise;
  } finally { unsubscribe?.(); }
}

/** Only returns whitelisted canvas patches; no generated code or external actions. */
export async function askAgent(text: string, context: AgentContext): Promise<AgentResult> {
  const boundedText = String(text ?? '').slice(0, 1200);
  const explicit = parseExplicitIntent(boundedText, context);
  if (explicit) return buildResponse(explicit, context, 'rules');
  if (status.state === 'ready') {
    try {
      const result = await request('classify', { text: boundedText }, 12_000);
      if (result.intent && typeof result.intent === 'string') {
        return buildResponse({ intent: result.intent } as IntentCommand, context, 'transformers');
      }
      return buildResponse({ intent: 'unknown' }, context, 'transformers');
    } catch {
      return { ...buildResponse({ intent: 'unknown' }, context, 'rules'), text: 'La IA del navegador tardó demasiado. Los comandos preparados siguen disponibles: prueba “Agrega vecinos”, “Ver sensores” o “Intervenir ahora”.' };
    }
  }
  return buildResponse({ intent: 'unknown' }, context, 'rules');
}
