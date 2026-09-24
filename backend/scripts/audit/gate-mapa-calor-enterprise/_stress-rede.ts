import 'reflect-metadata';
import * as jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, seedUser } from './_lib';
const S = process.env.JWT_SECRET!;
const MT = process.env.METRICS_TOKEN ?? '' /* do .env — nunca literal (valor antigo vazou e foi rotacionado) */;
const B = [0.01,0.025,0.05,0.1,0.25,0.5,1,2.5,5,Infinity];
const H=(t:string)=>({authorization:`Bearer ${t}`});
async function hist(){const txt=await(await fetch(`${API}/metrics`,{headers:{authorization:`Bearer ${MT}`}})).text();const le:any={};let c=0,s=0;for(const l of txt.split('\n')){if(!l.startsWith('techdriver_heatmap_request_duration_seconds'))continue;if(!l.includes('modo="rede"'))continue;const v=Number(l.trim().split(/\s+/).pop());if(l.includes('_bucket{')){const m=l.match(/le="([^"]+)"/);if(m)le[m[1]]=(le[m[1]]||0)+v;}else if(l.includes('_count{'))c+=v;else if(l.includes('_sum{'))s+=v;}return{c,s,le};}
function pct(a:any,d:any,p:number){const t=d.c-a.c;if(t<=0)return 0;const target=p/100*t;let pc=0,pl=0;for(const b of B){const k=b===Infinity?'+Inf':String(b);const cum=(d.le[k]||0)-(a.le[k]||0);if(cum>=target){if(b===Infinity)return pl*1000;return(pl+(target-pc)/Math.max(1,cum-pc)*(b-pl))*1000;}pc=cum;pl=b===Infinity?pl:b;}return pl*1000;}
(async()=>{
  await AppDataSource.initialize();
  const qr=AppDataSource.createQueryRunner();await qr.connect();await qr.query('SET statement_timeout=0');
  const db={query:(q:string,p?:any[])=>qr.query(q,p)} as any;
  const toks:string[]=[];
  for(let i=0;i<100;i++){const id=randomUUID();await seedUser(db,id,`gsr-${i}-${id.slice(0,6)}@x.test`,'MASTER_ADMIN',null,'x');toks.push(jwt.sign({sub:id,role:'MASTER_ADMIN',email:`x${i}@x.test`},S,{expiresIn:'30m'}));}
  const [{mn,mx}]=await db.query(`SELECT MIN(c.created_at)::date::text mn,MAX(c.created_at)::date::text mx FROM corridas c JOIN tenants t ON t.id=c.tenant_id WHERE t.name LIKE 'GESC-%'`);
  const url=`/heatmap?dataInicial=${mn}T00:00:00.000Z&dataFinal=${mx}T23:59:59.999Z`;
  await fetch(`${API}${url}`,{headers:H(toks[0])});
  const out:any={};
  for(const c of [50,100]){
    const a=await hist();const st:any={};
    for(let r=0;r<5;r++){const batch=await Promise.all(Array.from({length:c},(_,i)=>fetch(`${API}${url}`,{headers:H(toks[i%toks.length])}).then(async x=>{await x.text();return x.status;})));for(const s of batch)st[s]=(st[s]||0)+1;await new Promise(z=>setTimeout(z,400));}
    await new Promise(z=>setTimeout(z,600));
    const d=await hist();
    out[c]={p50:+pct(a,d,50).toFixed(0),p95:+pct(a,d,95).toFixed(0),p99:+pct(a,d,99).toFixed(0),media:+((d.s-a.s)/(d.c-a.c)*1000).toFixed(0),status:st};
    console.log(`rede c${c}: server p50=${out[c].p50} p95=${out[c].p95} p99=${out[c].p99} media=${out[c].media} status=${JSON.stringify(st)}`);
  }
  await db.query(`DELETE FROM users WHERE email LIKE 'gsr-%@x.test'`);
  require('fs').writeFileSync(__dirname+'/gate-definitivo-stress-rede.json',JSON.stringify({quando:new Date().toISOString(),janela:{de:mn,ate:mx},rede:out},null,2));
  await qr.release();await AppDataSource.destroy();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
