/* eslint-disable no-console */
import { execSync } from 'child_process';
import { API, get, post } from '../gate11/_lib';

export * from '../gate11/_lib';

export const DOCKER = process.env.DOCKER_BIN || 'docker';
export const sh = (c: string) => execSync(c, { stdio: 'pipe' }).toString().trim();
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** força o refresh dos snapshots (live + controladoria) e espera terminar. */
export async function refreshSnapshots(tk: string): Promise<number> {
  const r = await post('/analytics/rollup/refresh-snapshots', tk, {});
  return r.status;
}

export async function snapshotsStatus(tk: string): Promise<any> {
  return (await get('/analytics/rollup/snapshots-status', tk)).body?.data;
}

/** p50/p95/p99 de `total` requisições em blocos de `conc`. Token renovável. */
export async function medir(
  url: string, tkFn: () => Promise<string>, conc: number, total: number,
): Promise<{ p50: number; p95: number; p99: number; max: number; ok200: number; n: number }> {
  const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };
  let tk = await tkFn();
  await fetch(`${API}${url}`, { headers: { authorization: `Bearer ${tk}` } });
  const lat: number[] = []; let ok200 = 0; let done = 0;
  while (done < total) {
    const lote = Math.min(conc, total - done);
    const res = await Promise.all(Array.from({ length: lote }, async () => {
      const s = Date.now();
      const r = await fetch(`${API}${url}`, { headers: { authorization: `Bearer ${tk}` } });
      await r.text();
      return { ms: Date.now() - s, status: r.status };
    }));
    for (const x of res) { lat.push(x.ms); if (x.status === 200) ok200++; }
    done += lote;
    if (done % 400 === 0) tk = await tkFn();
  }
  return { p50: pct(lat, 50), p95: pct(lat, 95), p99: pct(lat, 99), max: Math.max(...lat), ok200, n: lat.length };
}
