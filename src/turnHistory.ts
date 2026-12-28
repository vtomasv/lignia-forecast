import { normalize } from './ai/intents.mjs';
import type { Reply, Score } from './types';

export type Message = Reply & {
  user?: boolean;
  id: number;
  changed?: boolean;
  privateSkill?: boolean;
  label?: string;
  target?: string;
  turnId?: string;
  score?: Score;
  voteReason?: string;
  retry?: string;
  issuedFor?: string;
};
type Thread = { id: string; messages: Message[] };
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join('');
const key = (scope: string) => 'lignia.thread.v1.' + scope;

// Only a tab-local transcript. A reload must not re-enable a proposed action,
// restore revoked guidance, re-send a prompt or bypass a destination check.
export function loadThread(scope: string): Thread {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key(scope)) || 'null');
    if (
      scope &&
      saved &&
      /^[a-f0-9]{32}$/.test(saved.id) &&
      Array.isArray(saved.messages) &&
      saved.messages.length <= 30 &&
      saved.messages.every(
        (m: Message) =>
          m && typeof m.text === 'string' && typeof m.engine === 'string' && Number.isSafeInteger(m.id),
      )
    ) {
      return { id: saved.id, messages: saved.messages.map(transcript) };
    }
  } catch {
    /* Disabled storage or a damaged session. */
  }
  return { id: newId(), messages: [] };
}
function transcript(m: Message): Message {
  return {
    id: m.id,
    user: !!m.user,
    text: m.text,
    engine: m.engine,
    label: m.label,
    target: m.target,
    source: m.source,
    reason: m.reason,
    responseId: m.responseId,
    turnId: m.turnId,
    score: m.score,
    voteReason: m.voteReason,
  };
}
export function saveThread(scope: string, id: string, messages: Message[]) {
  if (!scope) return;
  try {
    const safe = messages.filter((m) => !m.privateSkill && !m.draft && !m.decision).map(transcript);
    if (safe.length) sessionStorage.setItem(key(scope), JSON.stringify({ id, messages: safe }));
    else sessionStorage.removeItem(key(scope));
  } catch {
    /* The in-memory conversation still works without browser storage. */
  }
}

// A short answer may resolve only the immediately preceding clarification.
export function followUp(last: Message | undefined, input: string, selection: string) {
  if (last?.issuedFor !== selection || !last?.choices?.length) return;
  const n = normalize(input)
    .replace(/[.?!¿¡]/g, '')
    .trim();
  const key = [
    [/^(?:(?:la |solo )?(?:linea |l)?)?(?:1|uno|una)$/, 'Línea 1'],
    [/^(?:(?:la |solo )?(?:linea |l)?)?(?:2|dos)$/, 'Línea 2'],
    [/^(?:el )?(?:total(?: de)?(?: planta)?|planta)$/, 'Total planta'],
    [/^(?:comparar )?(?:ambas(?: lineas)?|las dos)$/, 'Comparar ambas'],
  ] as const;
  const label = key.find(([regex]) => regex.test(n))?.[1];
  return last.choices.find((choice) => choice.label === label)?.question;
}
