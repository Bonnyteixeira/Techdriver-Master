import {
  servicoExigeConfirmacaoMotorista, servicoExigeConfirmacaoPassageiro, servicoExigeObservacao,
  servicoExigeUpload, servicoBloqueiaAgendamento, servicoExigeAprovacaoOperacional, calcularMultaCancelamento,
} from './custom-service-operational-rules';

const servico = (regras: Record<string, unknown>, multa: Record<string, unknown> = {}, nome = 'Serviço') =>
  ({ nome, config: { regras, multa } }) as any;

describe('custom-service-operational-rules (Missão Enterprise Gold — Achado C2)', () => {
  it('cada toggle simples reflete exatamente o campo em config.regras', () => {
    expect(servicoExigeConfirmacaoMotorista(servico({ exigirConfirmacaoMotorista: true }))).toBe(true);
    expect(servicoExigeConfirmacaoMotorista(servico({ exigirConfirmacaoMotorista: false }))).toBe(false);
    expect(servicoExigeConfirmacaoMotorista(servico({}))).toBe(false);

    expect(servicoExigeConfirmacaoPassageiro(servico({ exigirConfirmacaoPassageiro: true }))).toBe(true);
    expect(servicoExigeObservacao(servico({ solicitarObservacao: true }))).toBe(true);
    expect(servicoExigeUpload(servico({ solicitarUpload: true }))).toBe(true);
    expect(servicoExigeAprovacaoOperacional(servico({ exigirAprovacaoOperacional: true }))).toBe(true);
  });

  describe('servicoBloqueiaAgendamento', () => {
    it('permitirAgendamento=false bloqueia', () => {
      expect(servicoBloqueiaAgendamento(servico({ permitirAgendamento: false }))).toBe(true);
    });
    it('permitirAgendamento=true ou ausente não bloqueia', () => {
      expect(servicoBloqueiaAgendamento(servico({ permitirAgendamento: true }))).toBe(false);
      expect(servicoBloqueiaAgendamento(servico({}))).toBe(false);
    });
  });

  describe('calcularMultaCancelamento', () => {
    it('sem nenhum toggle, não cobra nada', () => {
      expect(calcularMultaCancelamento([servico({}, { valor: 50 })])).toEqual({ valor: 0, detalhe: [] });
    });
    it('aplicarMulta soma o valor real de config.multa.valor', () => {
      const r = calcularMultaCancelamento([servico({ aplicarMulta: true }, { valor: 25 }, 'Pet')]);
      expect(r.valor).toBe(25);
      expect(r.detalhe).toEqual(['Pet: R$ 25.00']);
    });
    it('permitirCancelamentoSemMulta zera a multa DESTE serviço mesmo com aplicarMulta true', () => {
      const r = calcularMultaCancelamento([servico({ aplicarMulta: true, permitirCancelamentoSemMulta: true }, { valor: 25 })]);
      expect(r.valor).toBe(0);
    });
    it('soma vários serviços independentemente', () => {
      const r = calcularMultaCancelamento([
        servico({ aplicarMulta: true }, { valor: 10 }, 'A'),
        servico({ aplicarMulta: true }, { valor: 15 }, 'B'),
        servico({ permitirCancelamentoSemMulta: true, aplicarMulta: true }, { valor: 999 }, 'C'),
      ]);
      expect(r.valor).toBe(25);
      expect(r.detalhe).toEqual(['A: R$ 10.00', 'B: R$ 15.00']);
    });
  });
});
