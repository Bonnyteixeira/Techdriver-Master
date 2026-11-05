import { BadRequestException } from '@nestjs/common';

// ─── RN-078 — regras do agendamento pelo passageiro ─────────────────────────
//
// Antecedência mínima e máxima são decisão da franquia (Painel > Corridas >
// Configurações, chave CORRIDAS_CONFIG do tenant — mesma configuração de
// tempoMaximoEsperaMinutos/tempoCardAceitoSegundos). Sem configuração salva
// valem os padrões de produto abaixo. A categoria precisa ter
// `allowsScheduling` (checado em CorridasService.assertAgendavel). O toggle
// "Permitir Corridas Agendadas" da mesma tela desligado fecha o agendamento.

export const AGENDAMENTO_ANTECEDENCIA_MIN_PADRAO_MIN = 30;
export const AGENDAMENTO_ANTECEDENCIA_MAX_PADRAO_DIAS = 30;

export interface ConfigAgendamento {
  /** Toggle "Permitir Corridas Agendadas" (ausente = permitido). */
  permitido: boolean;
  antecedenciaMinimaMinutos: number;
  antecedenciaMaximaDias: number;
}

/** Lê as chaves de agendamento de CORRIDAS_CONFIG (JSON salvo pelo painel). */
export function lerConfigAgendamento(raw: string | null | undefined): ConfigAgendamento {
  let parsed: {
    permitirCorridasAgendadas?: unknown; agendamentoAntecedenciaMinimaMinutos?: unknown; agendamentoAntecedenciaMaximaDias?: unknown;
  } = {};
  if (raw) {
    try {
      parsed = JSON.parse(raw) as typeof parsed;
    } catch {
      parsed = {};
    }
  }
  const min = Number(parsed.agendamentoAntecedenciaMinimaMinutos);
  const max = Number(parsed.agendamentoAntecedenciaMaximaDias);
  return {
    permitido: parsed.permitirCorridasAgendadas !== false,
    antecedenciaMinimaMinutos: Number.isFinite(min) && min >= 0 ? min : AGENDAMENTO_ANTECEDENCIA_MIN_PADRAO_MIN,
    antecedenciaMaximaDias: Number.isFinite(max) && max > 0 ? max : AGENDAMENTO_ANTECEDENCIA_MAX_PADRAO_DIAS,
  };
}

/** 400 AGENDAMENTO_DESATIVADO (toggle da franquia) ou AGENDAMENTO_ANTECEDENCIA (cedo ou longe demais). */
export function assertAntecedencia(agendadoPara: Date, agora: Date, cfg: ConfigAgendamento): void {
  if (!cfg.permitido) {
    throw new BadRequestException({ message: 'Esta operação não aceita corridas agendadas no momento.', code: 'AGENDAMENTO_DESATIVADO' });
  }
  const t = agendadoPara.getTime();
  if (!Number.isFinite(t)) {
    throw new BadRequestException({ message: 'Horário do agendamento inválido.', code: 'AGENDAMENTO_ANTECEDENCIA' });
  }
  const minimo = agora.getTime() + cfg.antecedenciaMinimaMinutos * 60_000;
  const maximo = agora.getTime() + cfg.antecedenciaMaximaDias * 86_400_000;
  if (t < minimo) {
    throw new BadRequestException({
      message: `Agende com pelo menos ${cfg.antecedenciaMinimaMinutos} minutos de antecedência.`,
      code: 'AGENDAMENTO_ANTECEDENCIA',
    });
  }
  if (t > maximo) {
    throw new BadRequestException({
      message: `Agende com no máximo ${cfg.antecedenciaMaximaDias} dias de antecedência.`,
      code: 'AGENDAMENTO_ANTECEDENCIA',
    });
  }
}

/**
 * `data` (YYYY-MM-DD) e `hora` (HH:mm) em horário de Brasília — o formato que
 * o scheduler compara (`(data || ' ' || hora)::timestamp`, sessão em
 * America/Sao_Paulo, ver docker-compose PGTZ).
 */
export function dataHoraBrasilia(d: Date): { data: string; hora: string } {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? '00';
  return { data: `${p('year')}-${p('month')}-${p('day')}`, hora: `${p('hour')}:${p('minute')}` };
}
