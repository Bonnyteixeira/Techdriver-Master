/* eslint-disable no-console */
// Helpers específicos do Gate Cercas Geográficas.
import { post } from './_lib';
import { randomUUID } from 'crypto';

// Quadrado ~1,1km em torno da Sé (SP).
export const POLI_SE = [
  { lat: -23.556, lng: -46.640 },
  { lat: -23.556, lng: -46.630 },
  { lat: -23.546, lng: -46.630 },
  { lat: -23.546, lng: -46.640 },
];
export const PONTO_DENTRO = { lat: -23.551, lng: -46.635 };
export const PONTO_FORA = { lat: -23.700, lng: -46.700 };
export const PONTO_BORDA = { lat: -23.556, lng: -46.635 }; // exatamente sobre a aresta sul

export const REGRAS_LIVRES = {
  permitirEmbarque: true, permitirDesembarque: true,
  permitirInicioCorrida: true, permitirFinalizacaoCorrida: true,
};

export async function seedCidade(db: any, tenantId: string, nome = 'São Paulo'): Promise<string> {
  const id = randomUUID();
  await db.query(
    `INSERT INTO cities (id,tenant_id,name,state,country,city_type,status,radius_km,created_at,updated_at)
     VALUES ($1,$2,$3,'SP','BR','PROPRIA','ATIVA',30,now(),now())`,
    [id, tenantId, nome],
  );
  return id;
}

export async function seedCategoria(db: any, tenantId: string, nome = 'Standard'): Promise<string> {
  const id = randomUUID();
  await db.query(
    `INSERT INTO service_categories (id,tenant_id,name,base_fare,price_per_km,price_per_minute,minimum_fare,active,created_at,updated_at)
     VALUES ($1,$2,$3,5,2,0.5,8,true,now(),now())`,
    [id, tenantId, nome],
  );
  return id;
}

export const AUDIT_TAG = 'gate-geofences-enterprise';

export function cercaBody(over: Record<string, unknown> = {}) {
  return {
    nome: 'Cerca ' + Math.random().toString(36).slice(2, 7),
    descricao: AUDIT_TAG,
    status: 'Ativa',
    cidadeId: over.cidadeId,
    tipoCobertura: 'PERSONALIZADA',
    tipoDesenho: 'POLIGONO',
    poligono: POLI_SE,
    circuloCentro: null,
    circuloRaioMetros: 0,
    centro: PONTO_DENTRO,
    areaKm2: 0,
    categoriasTodas: true,
    categoriasIds: [],
    regras: REGRAS_LIVRES,
    cor: '#0055FF',
    transparencia: 35,
    ...over,
  };
}

export async function criarCerca(token: string, tenantIdParam: string | null, over: Record<string, unknown> = {}) {
  const q = tenantIdParam ? `?tenantId=${tenantIdParam}` : '';
  return post(`/geofences${q}`, token, cercaBody(over));
}

// Cria uma corrida REAL diretamente no banco (EM_ANDAMENTO por padrão) para os
// testes de regras operacionais em iniciar()/finalizar().
export async function seedCorrida(
  db: any, tenantId: string, passageiroId: string, motoristaId: string, categoriaId: string,
  origem: { lat: number; lng: number }, destino: { lat: number; lng: number },
  status = 'EM_ANDAMENTO',
): Promise<string> {
  const id = randomUUID();
  await db.query(
    `INSERT INTO corridas
       (id,tenant_id,passageiro_id,motorista_id,categoria_id,status,origem_endereco,destino_endereco,
        origem_lat,origem_lng,destino_lat,destino_lng,pagamento_metodo,
        exige_pin_embarque,exige_codigo_embarque,avisar_motorista,avisar_passageiro,created_at,updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,'O','D',$7,$8,$9,$10,'DINHEIRO',false,false,false,false,now(),now())`,
    [id, tenantId, passageiroId, motoristaId, categoriaId, status, origem.lat, origem.lng, destino.lat, destino.lng],
  );
  return id;
}

// Remove QUALQUER cerca de rede deixada por uma execução anterior do gate
// (o gate cria cercas de rede com descricao = AUDIT_TAG). Chamado no início de
// cada critério que depende de "sem cerca restritiva".
export async function limparCercasRedeDoGate(db: any): Promise<void> {
  await db.query(`DELETE FROM geofences WHERE tenant_id IS NULL AND descricao = $1`, [AUDIT_TAG]);
}

export async function seedPax(db: any, tenantId: string): Promise<string> {
  const id = randomUUID();
  await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'Pax',$3,'ATIVO',now(),now())`, [id, tenantId, `pax-${id.slice(0, 6)}@x.test`]);
  return id;
}
export async function seedMot(db: any, tenantId: string): Promise<string> {
  const id = randomUUID();
  await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at) VALUES ($1,$2,'Mot',$3,'ATIVO',5,now(),now())`, [id, tenantId, `mot-${id.slice(0, 6)}@x.test`]);
  return id;
}

export async function limparTenant(db: any, tenantIds: string[]): Promise<void> {
  const arr = `ARRAY[${tenantIds.map((t) => `'${t}'`).join(',')}]::uuid[]`;
  await db.query(`DELETE FROM corridas WHERE tenant_id = ANY(${arr})`);
  // Cercas do tenant + as de REDE criadas por este gate (descricao = tag, ou
  // nomes de teste conhecidos — a Central de Inteligência Urbana usa outros).
  await db.query(
    `DELETE FROM geofences WHERE tenant_id = ANY(${arr})
       OR (tenant_id IS NULL AND (descricao = $1 OR nome IN ('rede','cerca-de-rede','Tradicional','Zona Centro','Zona Centro v2','Área Premium Rede','Rede sem embarque','Rede sem embarque • Cópia','Zona Centro • Cópia')))`,
    [AUDIT_TAG],
  );
  await db.query(`DELETE FROM service_categories WHERE tenant_id = ANY(${arr})`);
  await db.query(`DELETE FROM cities WHERE tenant_id = ANY(${arr})`);
  await db.query(`DELETE FROM motoristas WHERE tenant_id = ANY(${arr})`);
  await db.query(`DELETE FROM passageiros WHERE tenant_id = ANY(${arr})`);
  await db.query(`DELETE FROM users WHERE email LIKE 'gdf-%'`);
  await db.query(`DELETE FROM tenants WHERE id = ANY(${arr})`);
}
