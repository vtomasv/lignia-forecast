import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import QRCode from 'qrcode';
import { createLigniaServer } from '../server/index.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
console.log('\nPreparando Lignia Forecast…\n');
const build = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
const buildCode = await new Promise(resolveBuild => {
  build.on('error', error => { console.error(error.message); resolveBuild(1); });
  build.on('exit', code => resolveBuild(code ?? 1));
});
if (buildCode !== 0) process.exit(buildCode);

const server = createLigniaServer();
try {
  const info = await server.start();
  console.log(server.announcement);
  console.log(`\nLIGNIA FORECAST · DEMO LOCAL\n\nNotebook: ${info.localUrl}\nCelular:  ${info.preferredUrl}\n\nConecta el celular y el notebook a la misma red.\nEscanea este QR para elegir tu perfil:\n`);
  console.log(await QRCode.toString(`${info.preferredUrl}/?join=1`, { type: 'terminal', small: true, errorCorrectionLevel: 'M' }));
  if (info.urls.length > 1) {
    console.log('Otras conexiones disponibles:');
    for (const connection of info.urls) console.log(`  ${connection.name}: ${connection.url}`);
  }
  console.log('\nEl QR de la pantalla se actualiza si cambias de red.\nDeja esta ventana abierta durante la demo. Para detener: Control+C.\n');
} catch (error) {
  console.error(error.code === 'EADDRINUSE'
    ? `El puerto ${process.env.PORT || 4173} ya está ocupado. Cierra la otra instancia o inicia con PORT=4174 npm start.`
    : `No se pudo iniciar Lignia: ${error.message}`);
  process.exit(1);
}

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  await server.stop();
  process.exit(0);
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
