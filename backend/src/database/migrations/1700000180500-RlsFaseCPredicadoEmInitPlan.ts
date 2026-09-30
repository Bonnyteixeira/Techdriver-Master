import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas } from '../rls/politicas-rls';
import { FASE_B } from './1700000178000-RlsFaseCContextoDeclarado';
import { LOTE_1 } from './1700000179000-RlsFaseCLote1Financeiro';
import { LOTE_2 } from './1700000180000-RlsFaseCLote2DadosPessoais';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C — mesma semântica, predicados em InitPlan (achado de desempenho).
//
//  As policies chamavam app_rls_tenant_ok()/app_rls_posse_ok() direto; o
//  Postgres reavaliava current_setting() linha a linha. Medido em motoristas
//  (100 mil linhas de uma franquia, request de franquia): 121 ms sem RLS →
//  327 ms com RLS. Com cada GUC lida por subselect escalar (InitPlan, 1 vez por
//  consulta): 146 ms, e a contagem sem filtro volta ao índice (18 ms).
//
//  O gerador (database/rls/politicas-rls.ts) já emite a forma nova; esta
//  migration reaplica as tabelas cobertas ANTES dela (Fase B + Lotes 1 e 2).
//  Os lotes seguintes já nascem na forma nova. down(): nada a desfazer — a
//  forma antiga tem a mesma semântica e só é mais lenta.
// ─────────────────────────────────────────────────────────────────────────────
export class RlsFaseCPredicadoEmInitPlan1700000180500 implements MigrationInterface {
  name = 'RlsFaseCPredicadoEmInitPlan1700000180500';

  async up(qr: QueryRunner): Promise<void> {
    await aplicarPoliticas(qr, [...FASE_B, ...LOTE_1, ...LOTE_2]);
  }

  async down(): Promise<void> {
    // Mesma semântica — manter a forma otimizada.
  }
}
