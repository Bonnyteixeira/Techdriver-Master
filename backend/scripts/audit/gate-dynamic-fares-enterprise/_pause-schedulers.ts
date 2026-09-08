/* eslint-disable no-console */
// Pausa temporária dos schedulers pesados (heatmap-snapshot, analytics-rollup)
// para medir performance do módulo Tarifas Dinâmicas numa bancada sem ruído.
// Reversível: `docker compose restart backend` re-registra os jobs repetíveis.
//   npx ts-node _pause-schedulers.ts pause | resume
import { Queue } from 'bullmq';

const connection = {
  host: process.env.DB_HOST_REDIS || 'localhost',
  port: Number(process.env.REDIS_PORT || 6382),
  password: process.env.REDIS_PASSWORD || 'techdriver_redis',
};
const QUEUES = ['heatmap-snapshot', 'analytics-rollup'];
const mode = process.argv[2] || 'pause';

async function main() {
  for (const name of QUEUES) {
    const q = new Queue(name, { connection });
    if (mode === 'pause') {
      const reps = await q.getRepeatableJobs();
      for (const r of reps) { await q.removeRepeatableByKey(r.key); console.log(`  ${name}: repeatable removido (${r.name})`); }
      for (const st of ['delayed', 'wait', 'paused', 'active'] as const) {
        const jobs = await q.getJobs([st] as any, 0, 1000);
        for (const j of jobs) { await j.remove().catch(() => undefined); }
        if (jobs.length) console.log(`  ${name}: ${jobs.length} job(s) ${st} removidos`);
      }
      await q.pause();
      console.log(`✔ ${name} PAUSADA`);
    } else {
      await q.resume();
      console.log(`✔ ${name} retomada (restart do backend re-registra os repeatables)`);
    }
    await q.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
