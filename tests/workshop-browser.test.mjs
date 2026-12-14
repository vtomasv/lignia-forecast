import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
test('Chromium recorre el taller integrado y la copia autónoma', {
  skip:process.env.GITHUB_ACTIONS !== 'true' || process.platform !== 'linux'
    ? 'La validación de navegador se ejecuta en el runner Linux de GitHub. Para realizarla localmente usar npm run workshop:browser.' : false,
  timeout:120000
},async()=>{
  const cwd=new URL('../',import.meta.url);
  await run(process.execPath,['scripts/build-workshop.mjs'],{cwd});
  await run(process.execPath,['scripts/workshop-browser.mjs'],{cwd});
});
