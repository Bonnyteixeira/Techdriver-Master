import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// P1-08 / RN-069 — recibo detalhado gerado pelo servidor (GET /corridas/:id/recibo,
// backend/src/corridas/recibo-corrida.service.ts). Antes o app montava o
// "comprovante" sozinho, só com o total — a composição do valor (tarifa,
// dinâmica, serviços, pedágios, espera, cupom) agora vem pronta do servidor e
// é a mesma no app, no PDF e no e-mail.
export interface ReciboItem {
  codigo: 'TARIFA_BASE' | 'DINAMICA' | 'SERVICOS' | 'PEDAGIOS' | 'TAXA_ESPERA' | 'DESCONTO_CUPOM';
  descricao: string;
  valor: number; // negativo para desconto
}

export interface ReciboCorrida {
  rideId: string;
  codigo: string;
  emitidoEm: string;
  iniciadoAt: string | null;
  finalizadoAt: string | null;
  origemEndereco: string;
  destinoEndereco: string;
  paradas: string[];
  distanciaKm: number | null;
  duracaoMinutos: number | null;
  categoriaNome: string | null;
  passageiroNome: string | null;
  motoristaNome: string | null;
  veiculo: { descricao: string; placa: string } | null;
  pagamentoMetodo: string | null;
  pagamentoStatus: string | null;
  cupomCodigo: string | null;
  itens: ReciboItem[];
  total: number;
}

export const receiptService = {
  async obter(rideId: string): Promise<ReciboCorrida> {
    const { data } = await api.get(Endpoints.CORRIDA_RECIBO(rideId));
    return data.data as ReciboCorrida;
  },

  /** Reenvia ao e-mail do cadastro; devolve o destino mascarado (ex.: an*@exemplo.com). */
  async enviarPorEmail(rideId: string): Promise<string> {
    const { data } = await api.post(Endpoints.CORRIDA_RECIBO_EMAIL(rideId));
    return data.data?.enviadoPara as string;
  },
};

export const PAGAMENTO_LABEL: Record<string, string> = {
  PIX: 'Pix', CARTAO_CREDITO: 'Cartão de crédito', CARTAO_DEBITO: 'Cartão de débito',
  CARTEIRA_DIGITAL: 'Carteira digital', DINHEIRO: 'Dinheiro',
};

export const fmtValorRecibo = (v: number) =>
  `${v < 0 ? '- ' : ''}${Math.abs(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** HTML do PDF "Baixar comprovante" — só com o que o servidor devolveu (texto livre escapado). */
export function reciboParaHtml(r: ReciboCorrida): string {
  const quando = r.finalizadoAt ? new Date(r.finalizadoAt) : null;
  const data = quando ? `${quando.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })} às ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '—';
  const linha = (rotulo: string, valor: string) =>
    `<tr><td style="padding:6px 0;color:#666;">${rotulo}</td><td style="padding:6px 0;text-align:right;">${valor}</td></tr>`;
  const itens = r.itens.map((i) => linha(esc(i.descricao), fmtValorRecibo(i.valor))).join('');
  return `
    <html>
      <head><meta charset="utf-8" /></head>
      <body style="font-family: -apple-system, Helvetica, Arial, sans-serif; padding: 32px; color: #1a1a1a; font-size: 13px;">
        <h1 style="font-size: 20px; margin-bottom: 4px;">Recibo de Corrida — TechDriver</h1>
        <p style="color: #666; font-size: 12px; margin-top: 0;">Código: #${esc(r.codigo)} · ${data}</p>
        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;" />
        <p><strong>Origem:</strong> ${esc(r.origemEndereco)}</p>
        ${r.paradas.map((p, i) => `<p><strong>Parada ${i + 1}:</strong> ${esc(p)}</p>`).join('')}
        <p><strong>Destino:</strong> ${esc(r.destinoEndereco)}</p>
        <p><strong>Distância:</strong> ${r.distanciaKm != null ? `${r.distanciaKm.toFixed(1)} km` : '—'} &nbsp; <strong>Duração:</strong> ${r.duracaoMinutos != null ? `${r.duracaoMinutos} min` : '—'}</p>
        ${r.categoriaNome ? `<p><strong>Categoria:</strong> ${esc(r.categoriaNome)}</p>` : ''}
        ${r.motoristaNome ? `<p><strong>Motorista:</strong> ${esc(r.motoristaNome)}${r.veiculo ? ` — ${esc(r.veiculo.descricao)} (${esc(r.veiculo.placa)})` : ''}</p>` : ''}
        <p><strong>Forma de pagamento:</strong> ${r.pagamentoMetodo ? esc(PAGAMENTO_LABEL[r.pagamentoMetodo] ?? r.pagamentoMetodo) : '—'}</p>
        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;" />
        <table style="width:100%;border-collapse:collapse;">${itens}
          <tr style="border-top:1px solid #ccc;"><td style="padding:10px 0;font-weight:700;">Total</td><td style="padding:10px 0;text-align:right;font-weight:700;font-size:18px;">${fmtValorRecibo(r.total)}</td></tr>
        </table>
        <p style="color: #999; font-size: 11px; margin-top: 24px;">Documento gerado pelo TechDriver — não é nota fiscal.</p>
      </body>
    </html>
  `;
}
