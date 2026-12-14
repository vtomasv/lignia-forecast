import { fileURLToPath } from 'node:url';
import { createLigniaServer } from '../server/index.mjs';
const port = Number(process.env.SKILLS_PORT || 4180);
const demo = createLigniaServer({
  host: '127.0.0.1',
  port,
  config: { key: '', skillDemo: true, publicUrl: 'http://localhost:' + port },
  dbPath: fileURLToPath(new URL('../.lignia/skills-demo.sqlite', import.meta.url)),
});
try {
  await demo.start();
  console.log('Laboratorio de skills · solo en este equipo · sin OpenAI');
  console.log('Operario    http://localhost:' + port + '/?view=consumo&skills=operator');
  console.log('Subgerencia http://localhost:' + port + '/?view=consumo&skills=manager');
  console.log('Revisión    http://127.0.0.1:' + port + '/?skills=review');
} catch (e) {
  console.error(
    e.code === 'EADDRINUSE' ? 'Puerto ocupado. Usa SKILLS_PORT=4181 npm run demo:skills.' : e.message,
  );
  await demo.stop();
  process.exitCode = 1;
}
const stop = () => demo.stop().finally(() => process.exit(0));
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
