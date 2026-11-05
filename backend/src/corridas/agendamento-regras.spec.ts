import { BadRequestException } from '@nestjs/common';
import {
  assertAntecedencia, dataHoraBrasilia, lerConfigAgendamento,
  AGENDAMENTO_ANTECEDENCIA_MIN_PADRAO_MIN, AGENDAMENTO_ANTECEDENCIA_MAX_PADRAO_DIAS,
} from './agendamento-regras';
import { divergencia } from './cotacao/cotacao.service';
import { CorridaCotacao } from './cotacao/corrida-cotacao.entity';

// RN-078 — regras do agendamento pelo passageiro (antecedência da franquia,
// data/hora de Brasília do scheduler e cotação presa ao horário agendado).
describe('RN-078 — regras do agendamento', () => {
  const agora = new Date('2026-12-01T12:00:00.000Z');

  it('sem configuração salva valem os padrões de produto; JSON inválido também', () => {
    const padrao = { permitido: true, antecedenciaMinimaMinutos: AGENDAMENTO_ANTECEDENCIA_MIN_PADRAO_MIN, antecedenciaMaximaDias: AGENDAMENTO_ANTECEDENCIA_MAX_PADRAO_DIAS };
    expect(lerConfigAgendamento(undefined)).toEqual(padrao);
    expect(lerConfigAgendamento('{quebrado')).toEqual(padrao);
    expect(lerConfigAgendamento(JSON.stringify({ agendamentoAntecedenciaMinimaMinutos: 60, agendamentoAntecedenciaMaximaDias: 7 })))
      .toEqual({ permitido: true, antecedenciaMinimaMinutos: 60, antecedenciaMaximaDias: 7 });
    expect(lerConfigAgendamento(JSON.stringify({ permitirCorridasAgendadas: false })).permitido).toBe(false);
    // Valores absurdos do JSON não derrubam a regra.
    expect(lerConfigAgendamento(JSON.stringify({ agendamentoAntecedenciaMinimaMinutos: -5, agendamentoAntecedenciaMaximaDias: 0 }))).toEqual(padrao);
  });

  it('antecedência mínima e máxima da franquia: 400 AGENDAMENTO_ANTECEDENCIA fora da janela', () => {
    const cfg = { permitido: true, antecedenciaMinimaMinutos: 30, antecedenciaMaximaDias: 7 };
    const em = (min: number) => new Date(agora.getTime() + min * 60_000);
    const codigo = (fn: () => void) => {
      try { fn(); return null; } catch (e) {
        expect(e).toBeInstanceOf(BadRequestException);
        return ((e as BadRequestException).getResponse() as { code?: string }).code;
      }
    };
    expect(codigo(() => assertAntecedencia(em(29), agora, cfg))).toBe('AGENDAMENTO_ANTECEDENCIA');
    expect(codigo(() => assertAntecedencia(em(30), agora, cfg))).toBeNull();
    expect(codigo(() => assertAntecedencia(em(7 * 1440), agora, cfg))).toBeNull();
    expect(codigo(() => assertAntecedencia(em(7 * 1440 + 1), agora, cfg))).toBe('AGENDAMENTO_ANTECEDENCIA');
    expect(codigo(() => assertAntecedencia(new Date('x'), agora, cfg))).toBe('AGENDAMENTO_ANTECEDENCIA');
    // "Permitir Corridas Agendadas" desligado no painel fecha o agendamento.
    expect(codigo(() => assertAntecedencia(em(60), agora, { ...cfg, permitido: false }))).toBe('AGENDAMENTO_DESATIVADO');
  });

  it('data/hora gravadas em horário de Brasília (o que o scheduler compara)', () => {
    expect(dataHoraBrasilia(new Date('2026-12-01T13:30:00.000Z'))).toEqual({ data: '2026-12-01', hora: '10:30' });
    // Virada de dia: 01:15 UTC ainda é o dia anterior em Brasília.
    expect(dataHoraBrasilia(new Date('2026-12-02T01:15:00.000Z'))).toEqual({ data: '2026-12-01', hora: '22:15' });
  });

  it('cotação de agendamento só agenda o mesmo horário (±1 min) e nunca vira corrida imediata', () => {
    const base = {
      origemLat: -23.55, origemLng: -46.63, destinoLat: -23.56, destinoLng: -46.64,
      paradas: [], categoriaId: 'cat-1', serviceOptionIds: [], cupomCodigo: null,
    };
    const cot = { ...base, agendadoPara: new Date('2026-12-01T13:30:00.000Z') } as unknown as CorridaCotacao;
    expect(divergencia(cot, { ...base, agendadoPara: '2026-12-01T13:30:30.000Z' })).toBeNull();
    expect(divergencia(cot, { ...base, agendadoPara: '2026-12-01T13:45:00.000Z' })).toBe('agendamento');
    expect(divergencia(cot, { ...base })).toBe('agendamento');
    const imediata = { ...base, agendadoPara: null } as unknown as CorridaCotacao;
    expect(divergencia(imediata, { ...base, agendadoPara: '2026-12-01T13:30:00.000Z' })).toBe('agendamento');
    expect(divergencia(imediata, { ...base })).toBeNull();
  });
});
