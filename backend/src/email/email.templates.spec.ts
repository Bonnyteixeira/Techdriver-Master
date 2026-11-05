import {
  templateMotoristaAprovado,
  templateCorridaFinalizada,
  templateOtpVerificacao,
  templateSaqueSolicitado,
  templateCredenciaisFuncionario,
  templateFranquiaCriada,
  templateReciboCorrida,
} from './email.templates';

// Auditoria de segurança (grupo Integrações/Público/Infra) — achado real:
// nome/origem/destino são texto livre digitado pelo usuário (motorista/
// passageiro no cadastro, ou o endereço da corrida) e eram interpolados sem
// escape no HTML do e-mail — um motorista/passageiro malicioso injetava
// markup arbitrário num e-mail transacional entregue a OUTRA pessoa (ex.:
// origem/destino escolhidos pelo passageiro chegam ao e-mail do motorista em
// corridaFinalizada). Estes testes travam que o payload nunca aparece cru no
// HTML gerado — sempre escapado.
const PAYLOAD = '<img src=x onerror=alert(1)>"\'&';
const PAYLOAD_ESCAPED = '&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;';

describe('email.templates — escape de HTML em campos de texto livre do usuário', () => {
  it('templateMotoristaAprovado escapa o nome', () => {
    const html = templateMotoristaAprovado(PAYLOAD);
    expect(html).not.toContain(PAYLOAD);
    expect(html).toContain(PAYLOAD_ESCAPED);
  });

  it('templateCorridaFinalizada escapa nome/origem/destino', () => {
    const html = templateCorridaFinalizada(PAYLOAD, 42.5, PAYLOAD, PAYLOAD, new Date('2026-01-01T12:00:00Z'));
    expect(html).not.toContain(PAYLOAD);
    // 3 ocorrências: nome, origem, destino
    expect(html.split(PAYLOAD_ESCAPED).length - 1).toBe(3);
  });

  it('templateOtpVerificacao escapa o nome (motivo é sempre uma string fixa do próprio backend)', () => {
    const html = templateOtpVerificacao(PAYLOAD, '123456', 'trocar o telefone da sua conta');
    expect(html).not.toContain(PAYLOAD);
    expect(html).toContain(PAYLOAD_ESCAPED);
  });

  it('templateSaqueSolicitado escapa o nome', () => {
    const html = templateSaqueSolicitado(PAYLOAD, 100, 'PROTO-1');
    expect(html).not.toContain(PAYLOAD);
    expect(html).toContain(PAYLOAD_ESCAPED);
  });

  it('templateCredenciaisFuncionario escapa o nome', () => {
    const html = templateCredenciaisFuncionario(PAYLOAD, 'user@td.com', 'senha123', 'https://painel.td.com');
    expect(html).not.toContain(PAYLOAD);
    expect(html).toContain(PAYLOAD_ESCAPED);
  });

  it('templateFranquiaCriada escapa nomeAdmin e nomeFranquia', () => {
    const html = templateFranquiaCriada(PAYLOAD, PAYLOAD, 'user@td.com', 'senha123', 'https://painel.td.com');
    expect(html).not.toContain(PAYLOAD);
    expect(html.split(PAYLOAD_ESCAPED).length - 1).toBe(2);
  });
});

describe('P1-08 — templateReciboCorrida', () => {
  const recibo = {
    codigo: 'A1B2C3D4', finalizadoAt: new Date('2026-11-01T12:00:00Z'), origemEndereco: PAYLOAD, destinoEndereco: 'Rua B',
    paradas: [PAYLOAD], distanciaKm: 8.4, duracaoMinutos: 21, categoriaNome: 'Econômico', passageiroNome: PAYLOAD,
    motoristaNome: 'Carlos', veiculo: { descricao: 'Fiat Argo', placa: 'ABC1D23' }, pagamentoMetodo: 'PIX',
    itens: [{ descricao: 'Tarifa da viagem', valor: 20 }, { descricao: 'Cupom X', valor: -3 }], total: 17,
  };

  it('mostra a composição do valor e o total, com desconto negativo', () => {
    const html = templateReciboCorrida(recibo);
    expect(html).toContain('Tarifa da viagem');
    expect(html).toContain('R$ 20,00');
    expect(html).toContain('- R$ 3,00');
    expect(html).toContain('R$ 17,00');
    expect(html).toContain('Pix');
  });

  it('escapa texto livre (endereços, paradas, nome)', () => {
    const html = templateReciboCorrida(recibo);
    expect(html).not.toContain(PAYLOAD);
    expect(html).toContain(PAYLOAD_ESCAPED);
  });
});
