// Dados auxiliares do módulo Pagamentos que ainda não têm suporte no backend.
// Transações, PIX, Reembolsos (via /payments/:id/refund), Falhas, Conciliação
// (via /payments/:id/gateway-status) e Logs (createdAt/updatedAt reais) usam
// dados REAIS de `Payment`. O que falta:
//  - Bandeira/parcelas do cartão: Payment não tem esses campos — determinístico.
//  - Boletos: método de pagamento BOLETO não existe no PaymentMethod real —
//    tela inteira é ilustrativa, com aviso explícito na UI.
//  - Webhook/última conexão dos gateways: não há esses campos no cadastro de
//    integrações da franquia (só nome do gateway + chave) — determinístico.
//  - Configurações do módulo: sem endpoint próprio — localStorage.

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

export type Bandeira = "Visa" | "Mastercard" | "Elo" | "American Express";
const BANDEIRAS: Bandeira[] = ["Visa", "Mastercard", "Elo", "American Express"];

export function detalheCartao(paymentId: string): { bandeira: Bandeira; parcelas: 1 | 2 | 3 | 4 } {
  const seed = hashSeed(paymentId);
  return { bandeira: BANDEIRAS[seed % BANDEIRAS.length], parcelas: (1 + (seed % 4)) as 1 | 2 | 3 | 4 };
}

/* ─── Boletos (tela ilustrativa — sem suporte real no backend) ─────────── */

export type StatusBoleto = "EMITIDO" | "PAGO" | "VENCIDO" | "CANCELADO";

export interface Boleto {
  id: string;
  codigo: string;
  usuarioNome: string;
  tenantId: string;
  valor: number;
  emissao: string;
  vencimento: string;
  status: StatusBoleto;
}

export function gerarBoletos(usuarios: { id: string; name: string; tenantId: string }[], quantidade = 30): Boleto[] {
  const hoje = new Date();
  const boletos: Boleto[] = [];
  usuarios.slice(0, quantidade).forEach((u, i) => {
    const seed = hashSeed(u.id);
    const diasEmissao = seed % 45;
    const emissao = new Date(hoje); emissao.setDate(hoje.getDate() - diasEmissao);
    const vencimento = new Date(emissao); vencimento.setDate(emissao.getDate() + 10);
    const opcoes: StatusBoleto[] = ["EMITIDO", "PAGO", "VENCIDO", "CANCELADO"];
    const status = vencimento < hoje && seed % 4 === 0 ? "VENCIDO" : opcoes[seed % opcoes.length];
    boletos.push({
      id: `boleto-${u.id}-${i}`,
      codigo: `BOL${(seed % 900000 + 100000)}`,
      usuarioNome: u.name,
      tenantId: u.tenantId,
      valor: 20 + (seed % 180),
      emissao: emissao.toISOString(),
      vencimento: vencimento.toISOString(),
      status,
    });
  });
  return boletos.sort((a, b) => new Date(b.emissao).getTime() - new Date(a.emissao).getTime());
}

/* ─── Gateways (overlay de dados não presentes no cadastro da franquia) ── */

export function detalheGateway(nomeGateway: string, tenantId: string): { webhookAtivo: boolean; ultimaConexao: string } {
  const seed = hashSeed(`${nomeGateway}-${tenantId}`);
  const minutosAtras = 2 + (seed % 240);
  const ultimaConexao = new Date(Date.now() - minutosAtras * 60000).toISOString();
  return { webhookAtivo: seed % 5 !== 0, ultimaConexao };
}

/* ─── Configurações do módulo ───────────────────────────────────────────── */

export interface ConfiguracoesPagamentos {
  reprocessamentoAutomatico: boolean;
  tempoExpiracaoPixMinutos: number;
  tentativasAutomaticas: number;
  logsCompletos: boolean;
  validacaoWebhook: boolean;
  protecaoDuplicidade: boolean;
}

const DEFAULT_CONFIG: ConfiguracoesPagamentos = {
  reprocessamentoAutomatico: false,
  tempoExpiracaoPixMinutos: 30,
  tentativasAutomaticas: 3,
  logsCompletos: true,
  validacaoWebhook: true,
  protecaoDuplicidade: true,
};

const CONFIG_KEY = "techdriver-pagamentos-configuracoes";
const delay = () => new Promise((resolve) => setTimeout(resolve, 100));

export const configuracoesPagamentosService = {
  async get(): Promise<ConfiguracoesPagamentos> {
    await delay();
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(DEFAULT_CONFIG));
      return DEFAULT_CONFIG;
    }
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesPagamentos;
    } catch {
      return DEFAULT_CONFIG;
    }
  },
  async update(payload: Partial<ConfiguracoesPagamentos>): Promise<ConfiguracoesPagamentos> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(CONFIG_KEY, JSON.stringify(atualizado));
    return atualizado;
  },
};
