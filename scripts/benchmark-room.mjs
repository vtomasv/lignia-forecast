// Reproducible microbenchmark of the exact coordinator used by /canvas.
// The browser, Socket.IO, the GPU, network transfer and Dot stay outside the timer.
import { cpus, arch, platform } from 'node:os';
import { createCanvasRuntime } from '../server/canvas-runtime.mjs';
import { catalog } from '../server/catalog.mjs';
import { initialCanvas, offer, verifiedFrame } from '../src/workshop/contract.ts';
import { turnContext } from '../src/canvasContract.ts';
import assert from 'node:assert/strict';

const users = 24,
  rounds = 10,
  pairs = 20;
const patterns = ['repeated', 'distinct'];
const dates = [
  [0, 5],
  [1, 5],
  [2, 5],
  [3, 5],
  [4, 5],
  [0, 4],
  [1, 4],
  [2, 4],
  [3, 4],
  [4, 4],
];
const actors = Array.from({ length: users }, (_, i) => ({
  canvas: true,
  role: 'operator',
  owner: 'bench-' + i,
}));
const percentile = (a, q) => a.toSorted((x, y) => x - y)[Math.ceil(q * a.length) - 1];
const median = (a) => {
  const s = a.toSorted((x, y) => x - y);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2;
};
const round = (x) => Number(x.toFixed(3));
async function trial(pattern, policy) {
  const room = createCanvasRuntime({ ttl: policy === 'private' ? 30000 : 0 });
  const samples = [],
    records = [],
    totals = { miss: 0, hit: 0, joined: 0 };
  const begin = performance.now();
  for (let r = 0; r < rounds; r++) {
    const [start, end] = dates[pattern === 'distinct' ? r : 0];
    const state = { ...initialCanvas, start, end };
    const metadata = offer(['full', 'base', 'previous', 'none'][r % 4], state.view);
    const wave = actors.map((actor, i) => {
      const turn = turnContext(state, catalog, {
        turnId: 't' + r + '-' + i,
        contextId: 'h' + i,
        revision: r + 1,
        boardVersion: r < 5 ? 1 : 2,
      });
      return { actor, req: { state, metadata, context: turn } };
    });
    const result = await Promise.all(
      wave.map(async ({ actor, req }) => {
        const t = performance.now();
        const frame = await room.render(actor, req, () => true);
        samples.push(performance.now() - t);
        return { req, actor, frame };
      }),
    );
    records.push(...result);
  }
  const elapsed = performance.now() - begin;
  for (const { req, actor, frame } of records) {
    totals[frame.trace.status]++;
    assert.ok(
      verifiedFrame(frame, req.state, catalog, req.context, req.metadata, actor.role),
      'CUADRO NO VERIFICADO',
    );
  }
  assert.equal(totals.miss, pattern === 'repeated' && policy === 'private' ? 2 * users : rounds * users);
  return {
    policy,
    pattern,
    n: samples.length,
    ...totals,
    p50: round(median(samples)),
    p95: round(percentile(samples, 0.95)),
    p99: round(percentile(samples, 0.99)),
    elapsed: round(elapsed),
  };
}
const rows = [];
for (let block = -2; block < pairs; block++) {
  const order = block % 2 ? ['private', 'off'] : ['off', 'private'];
  for (const pattern of Math.floor(block / 2) % 2 ? [...patterns].reverse() : patterns) {
    for (const policy of order) {
      const result = await trial(pattern, policy);
      if (block >= 0) rows.push({ block, ...result });
    }
  }
}
const summary = patterns.map((pattern) => {
  const get = (k) => rows.filter((x) => x.pattern === pattern && x.policy === k);
  const off = get('off'),
    on = get('private');
  const change = off.map((r, i) => on[i].p95 - r.p95);
  const describe = (a) => [Math.min(...a), median(a), Math.max(...a)].map(round);
  const report = (all) => ({
    loads: all[0].miss,
    p50: describe(all.map((r) => r.p50)),
    p95: describe(all.map((r) => r.p95)),
    elapsed: describe(all.map((r) => r.elapsed)),
  });
  return {
    pattern,
    off: report(off),
    private: report(on),
    deltaP95: describe(change),
    faster: change.filter((d) => d < 0).length,
  };
});
console.log(
  JSON.stringify(
    {
      method: 'in-process A2A · ten waves · version change at sixth wave · fields are min, median, max in ms',
      node: process.version,
      platform: platform(),
      arch: arch(),
      cpu: cpus()[0]?.model,
      users,
      rounds,
      pairs,
      discarded: 2,
      turns: rows.reduce((n, r) => n + r.n, 0),
      summary,
      rows,
    },
    null,
    2,
  ),
);
