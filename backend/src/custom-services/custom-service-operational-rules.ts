import { CustomService } from './entities/custom-service.entity';

// ─── Missão Enterprise Gold (Achado C2) — "Regras Operacionais" ────────────
//
// Os 9 toggles vivem em `config.regras` (RegrasConfig no frontend). Até esta
// missão só `bloquearDespachoIncompativel` tinha efeito real (Gate Final
// anterior, ver custom-service-eligibility.ts). Este módulo é o motor real
// dos outros 8, cada um plugado no ponto exato do ciclo de vida da corrida
// onde o toggle faz sentido:
//
//   • exigirConfirmacaoMotorista   → CorridasService.aceitar() exige
//     `confirmarServicos: true` no corpo quando algum serviço anexado exige.
//   • exigirConfirmacaoPassageiro  → Corrida nasce com
//     `confirmacaoPassageiroPendente=true`; CorridasService.iniciar() (Estado
//     04, embarque) bloqueia até o passageiro confirmar via endpoint próprio.
//   • solicitarObservacao          → CorridasService.create() exige
//     `observacaoPassageiro` não-vazio quando algum serviço anexado exige.
//   • solicitarUpload              → CorridasService.create() exige
//     `anexos` com pelo menos 1 item quando algum serviço anexado exige.
//   • permitirAgendamento          → CorridasAgendadasService.create()
//     rejeita anexar um serviço cujo `permitirAgendamento===false`.
//   • permitirCancelamentoSemMulta / aplicarMulta → calcularMultaCancelamento
//     abaixo, consumido por CorridasService.cancelar().
//   • exigirAprovacaoOperacional   → Corrida nasce com
//     `aprovacaoOperacionalStatus='PENDENTE'`; CorridasService.iniciarDespacho
//     não roda o motor de despacho automático até um MANAGER/TENANT_ADMIN
//     aprovar via endpoint próprio.
//
// `config.multa.valor` (bloco mais rico, editado em ServicoForm.tsx) é a
// fonte do VALOR da multa; `config.regras.aplicarMulta`/
// `permitirCancelamentoSemMulta` são o interruptor. As duas telas configuram
// o MESMO conceito com granularidades diferentes — nenhuma tabela nova
// precisou ser inventada.

interface RegrasConfig {
  exigirConfirmacaoMotorista?: unknown;
  exigirConfirmacaoPassageiro?: unknown;
  permitirCancelamentoSemMulta?: unknown;
  aplicarMulta?: unknown;
  solicitarObservacao?: unknown;
  solicitarUpload?: unknown;
  permitirAgendamento?: unknown;
  exigirAprovacaoOperacional?: unknown;
}

interface MultaConfig {
  aplicar?: unknown;
  valor?: unknown;
}

function getRegras(service: Pick<CustomService, 'config'>): RegrasConfig {
  return (service.config as { regras?: RegrasConfig } | undefined)?.regras ?? {};
}

function getMulta(service: Pick<CustomService, 'config'>): MultaConfig {
  return (service.config as { multa?: MultaConfig } | undefined)?.multa ?? {};
}

export function servicoExigeConfirmacaoMotorista(service: Pick<CustomService, 'config'>): boolean {
  return getRegras(service).exigirConfirmacaoMotorista === true;
}

export function servicoExigeConfirmacaoPassageiro(service: Pick<CustomService, 'config'>): boolean {
  return getRegras(service).exigirConfirmacaoPassageiro === true;
}

export function servicoExigeObservacao(service: Pick<CustomService, 'config'>): boolean {
  return getRegras(service).solicitarObservacao === true;
}

export function servicoExigeUpload(service: Pick<CustomService, 'config'>): boolean {
  return getRegras(service).solicitarUpload === true;
}

export function servicoBloqueiaAgendamento(service: Pick<CustomService, 'config'>): boolean {
  return getRegras(service).permitirAgendamento === false;
}

export function servicoExigeAprovacaoOperacional(service: Pick<CustomService, 'config'>): boolean {
  return getRegras(service).exigirAprovacaoOperacional === true;
}

/**
 * Multa de cancelamento agregada de todos os serviços anexados a uma
 * corrida. Regra por serviço: `permitirCancelamentoSemMulta===true` zera a
 * multa DESSE serviço (tem prioridade — é uma isenção explícita);
 * `aplicarMulta===true` soma `config.multa.valor` (fonte real do valor,
 * configurada em ServicoForm.tsx). Nem ambíguo nem inventado: um serviço sem
 * nenhum dos dois toggles simplesmente não contribui multa nenhuma (mesmo
 * comportamento de hoje, silencioso e correto).
 */
export function calcularMultaCancelamento(servicos: Pick<CustomService, 'config' | 'nome'>[]): { valor: number; detalhe: string[] } {
  let valor = 0;
  const detalhe: string[] = [];
  for (const s of servicos) {
    const regras = getRegras(s);
    if (regras.permitirCancelamentoSemMulta === true) continue;
    if (regras.aplicarMulta === true) {
      const valorServico = Number(getMulta(s).valor) || 0;
      if (valorServico > 0) {
        valor += valorServico;
        detalhe.push(`${s.nome}: R$ ${valorServico.toFixed(2)}`);
      }
    }
  }
  return { valor: +valor.toFixed(2), detalhe };
}
