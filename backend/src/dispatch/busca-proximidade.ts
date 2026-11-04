import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  D9 — filtro de proximidade do despacho DENTRO do Postgres, com índice
//  GIST, em vez de carregar a posição de todo motorista e filtrar por
//  haversine no Node (DispatchService.resolve, antes).
//
//  Duas implementações com a MESMA semântica de `ST_DWithin(geography)`:
//    • PostGIS — `ST_DWithin(geography, geography, metros)` + índice GIST na
//      expressão geography da posição (alvo oficial do D9);
//    • fallback `cube` + `earthdistance` — `earth_box(...) @> ll_to_earth(...)`
//      (usa o índice GIST em `ll_to_earth(latitude, longitude)`) refinado
//      por `earth_distance(...) <= metros` (o earth_box é um cubo que
//      envolve a esfera do raio, então sozinho deixaria passar os cantos).
//  PostGIS não está na imagem `postgres:16-alpine` (B-06): enquanto a troca
//  de imagem não for aprovada, o fallback é o padrão. A escolha vem de
//  `DESPACHO_BUSCA_PROXIMIDADE` (`earthdistance` | `postgis`); pedir PostGIS
//  sem a extensão instalada cai no fallback com aviso no log, nunca derruba
//  o despacho.
//
//  Vale a ÚLTIMA posição de cada motorista desde `desde` (o mesmo corte de
//  "online por ping" do TrackingService): a pré-seleção pelo índice acha quem
//  teve alguma posição recente dentro da caixa do raio; a posição mais nova
//  de cada um é que decide (motorista que saiu do raio não fica "preso" a um
//  ponto antigo).
// ─────────────────────────────────────────────────────────────────────────────

export interface ParametrosBuscaProximidade {
  tenantId: string;
  lat: number;
  lng: number;
  raioKm: number;
  /** Só estes motoristas (já filtrados pela elegibilidade). */
  motoristaIds: string[];
  /** Posições anteriores a este instante não contam. */
  desde: Date;
}

export interface BuscaProximidade {
  readonly nome: 'postgis' | 'earthdistance';
  /** motoristaId → distância (km) da última posição recente, só de quem está dentro do raio. */
  distanciasNoRaio(params: ParametrosBuscaProximidade): Promise<Map<string, number>>;
}

export const BUSCA_PROXIMIDADE = Symbol('BUSCA_PROXIMIDADE');

type Linha = { driver_id: string; metros: string | number };

function paraMapa(linhas: Linha[]): Map<string, number> {
  return new Map(linhas.map((l) => [l.driver_id, Number(l.metros) / 1000]));
}

export class BuscaProximidadeEarthdistance implements BuscaProximidade {
  readonly nome = 'earthdistance' as const;

  constructor(private readonly dataSource: DataSource) {}

  async distanciasNoRaio(p: ParametrosBuscaProximidade): Promise<Map<string, number>> {
    if (p.motoristaIds.length === 0 || !(p.raioKm > 0)) return new Map();
    const linhas: Linha[] = await this.dataSource.query(
      `WITH candidatos AS (
         SELECT DISTINCT driver_id FROM tracking_locations
          WHERE tenant_id = $1 AND driver_id = ANY($2::uuid[]) AND recorded_at >= $3
            AND earth_box(ll_to_earth($4, $5), $6) @> ll_to_earth(latitude, longitude)
       ), ultimas AS (
         SELECT DISTINCT ON (l.driver_id) l.driver_id, l.latitude, l.longitude
           FROM tracking_locations l JOIN candidatos c ON c.driver_id = l.driver_id
          WHERE l.tenant_id = $1 AND l.recorded_at >= $3
          ORDER BY l.driver_id, l.recorded_at DESC
       )
       SELECT driver_id, earth_distance(ll_to_earth(latitude, longitude), ll_to_earth($4, $5)) AS metros
         FROM ultimas
        WHERE earth_distance(ll_to_earth(latitude, longitude), ll_to_earth($4, $5)) <= $6`,
      [p.tenantId, p.motoristaIds, p.desde, p.lat, p.lng, p.raioKm * 1000],
    );
    return paraMapa(linhas);
  }
}

export class BuscaProximidadePostgis implements BuscaProximidade {
  readonly nome = 'postgis' as const;

  constructor(private readonly dataSource: DataSource) {}

  async distanciasNoRaio(p: ParametrosBuscaProximidade): Promise<Map<string, number>> {
    if (p.motoristaIds.length === 0 || !(p.raioKm > 0)) return new Map();
    const linhas: Linha[] = await this.dataSource.query(
      `WITH origem AS (SELECT ST_SetSRID(ST_MakePoint($5, $4), 4326)::geography AS g),
       candidatos AS (
         SELECT DISTINCT l.driver_id FROM tracking_locations l, origem o
          WHERE l.tenant_id = $1 AND l.driver_id = ANY($2::uuid[]) AND l.recorded_at >= $3
            AND ST_DWithin(ST_SetSRID(ST_MakePoint(l.longitude, l.latitude), 4326)::geography, o.g, $6)
       ), ultimas AS (
         SELECT DISTINCT ON (l.driver_id) l.driver_id, l.latitude, l.longitude
           FROM tracking_locations l JOIN candidatos c ON c.driver_id = l.driver_id
          WHERE l.tenant_id = $1 AND l.recorded_at >= $3
          ORDER BY l.driver_id, l.recorded_at DESC
       )
       SELECT u.driver_id, ST_Distance(ST_SetSRID(ST_MakePoint(u.longitude, u.latitude), 4326)::geography, o.g) AS metros
         FROM ultimas u, origem o
        WHERE ST_DWithin(ST_SetSRID(ST_MakePoint(u.longitude, u.latitude), 4326)::geography, o.g, $6)`,
      [p.tenantId, p.motoristaIds, p.desde, p.lat, p.lng, p.raioKm * 1000],
    );
    return paraMapa(linhas);
  }
}

/**
 * Escolhe a implementação na primeira busca (a extensão é consultada uma vez
 * só): PostGIS quando pedido e instalado; senão o fallback earthdistance.
 */
export class BuscaProximidadeSelecionada implements BuscaProximidade {
  private readonly logger = new Logger('BuscaProximidade');
  private escolhida: Promise<BuscaProximidade> | null = null;

  constructor(private readonly dataSource: DataSource, private readonly preferida: string | undefined) {}

  get nome(): 'postgis' | 'earthdistance' {
    return (this.preferida ?? '').toLowerCase() === 'postgis' ? 'postgis' : 'earthdistance';
  }

  distanciasNoRaio(params: ParametrosBuscaProximidade): Promise<Map<string, number>> {
    this.escolhida ??= this.escolher();
    return this.escolhida.then((impl) => impl.distanciasNoRaio(params));
  }

  private async escolher(): Promise<BuscaProximidade> {
    if (this.nome !== 'postgis') return new BuscaProximidadeEarthdistance(this.dataSource);
    const rows: unknown[] = await this.dataSource
      .query(`SELECT 1 FROM pg_extension WHERE extname = 'postgis'`)
      .catch(() => []);
    if (rows.length > 0) return new BuscaProximidadePostgis(this.dataSource);
    this.logger.warn('DESPACHO_BUSCA_PROXIMIDADE=postgis, mas a extensão postgis não está instalada (B-06) — usando cube+earthdistance.');
    return new BuscaProximidadeEarthdistance(this.dataSource);
  }
}
