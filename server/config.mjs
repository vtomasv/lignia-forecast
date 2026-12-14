import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

function env(path) {
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
}
// The workshop's secret lives outside the project. Never inject env into Vite.
export function configuration() {
  const local = env(fileURLToPath(new URL('../.env', import.meta.url)));
  const workshop = env(fileURLToPath(new URL('../../api-key/.env', import.meta.url)));
  const value = (k) => process.env[k] ?? local[k];
  return {
    key:
      value('OPENAI_API_KEY') ?? value('OPENAI_KEY') ?? workshop.OPENAI_API_KEY ?? workshop.OPENAI_KEY ?? '',
    model: value('OPENAI_MODEL') || 'gpt-4.1-mini',
    transcription: value('OPENAI_TRANSCRIPTION_MODEL') || 'gpt-transcribe',
    adminPin: value('LIGNIA_ADMIN_PIN'),
    managerPin: value('LIGNIA_MANAGER_PIN'),
    readerKey: value('LIGNIA_READER_KEY'),
    path: value('LIGNIA_DB') || fileURLToPath(new URL('../.lignia/plant.sqlite', import.meta.url)),
    publicUrl: value('PUBLIC_URL'),
    cert: value('LIGNIA_TLS_CERT'),
    tlsKey: value('LIGNIA_TLS_KEY'),
  };
}
