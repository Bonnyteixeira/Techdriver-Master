import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { RidePaymentMethod, RideStopPoint } from '../types/rideRequest.types';

// RN-078 — agendamento pelo passageiro. As regras (antecedência mínima e
// máxima, categoria com allowsScheduling, toggle da franquia) são do
// servidor; aqui só a montagem do horário e a leitura das respostas. O preço
// é o da cotação emitida para o horário escolhido (POST /corridas/estimar com
// `agendadoPara`), travado no agendamento.

export type StatusAgendamento = 'AGENDADA' | 'CONFIRMADA' | 'EM_EXECUCAO' | 'FINALIZADA' | 'CANCELADA';

// Espelha AgendamentoPassageiroView (backend/src/corridas/corridas-agendadas.service.ts).
export interface AgendamentoDto {
  id: string;
  status: StatusAgendamento;
  agendadoPara: string | null;
  data: string;
  hora: string;
  origem: string;
  destino: string;
  paradas: { endereco?: string; lat: number; lng: number }[];
  categoriaId: string | null;
  categoria: string | null;
  pagamentoMetodo: string | null;
  valorCotado: number | null;
  corridaId: string | null;
  podeCancelar: boolean;
}

export interface AgendarPayload {
  quoteId: string;
  agendadoPara: string;
  origemEndereco: string; origemLat: number; origemLng: number;
  destinoEndereco: string; destinoLat: number; destinoLng: number;
  paradas?: RideStopPoint[];
  categoriaId: string;
  serviceOptionIds?: string[];
  pagamentoMetodo: RidePaymentMethod;
  observacaoPassageiro?: string;
  cupomCodigo?: string;
}

export const agendamentoService = {
  async listar(): Promise<AgendamentoDto[]> {
    const { data } = await api.get(Endpoints.CORRIDAS_AGENDADAS_MINHAS);
    return data.data;
  },
  async agendar(payload: AgendarPayload): Promise<AgendamentoDto> {
    const { data } = await api.post(Endpoints.CORRIDAS_AGENDADAS_MINHAS, payload);
    return data.data;
  },
  async cancelar(id: string): Promise<AgendamentoDto> {
    const { data } = await api.delete(Endpoints.CORRIDA_AGENDADA_MINHA(id));
    return data.data;
  },
};

/** Antecedência que a tela já respeita ao oferecer horários (o servidor confere a da franquia). */
export const ANTECEDENCIA_PADRAO_MIN = 30;
export const PASSO_HORARIO_MIN = 15;
export const DIAS_OFERECIDOS = 7;

const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const dois = (n: number) => String(n).padStart(2, '0');

export interface DiaOpcao { chave: string; rotulo: string; dia: Date }
export interface HorarioOpcao { hora: number; minuto: number; rotulo: string }

/** Hoje + os próximos dias (meia-noite local de cada um). */
export function diasDisponiveis(agora: Date, n = DIAS_OFERECIDOS): DiaOpcao[] {
  return Array.from({ length: n }, (_, i) => {
    const dia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + i);
    const rotulo = i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : `${DIAS_SEMANA[dia.getDay()]}, ${dois(dia.getDate())}/${dois(dia.getMonth() + 1)}`;
    return { chave: `${dia.getFullYear()}-${dois(dia.getMonth() + 1)}-${dois(dia.getDate())}`, rotulo, dia };
  });
}

/** Horários de `passo` em `passo` minutos do dia, a partir de agora + antecedência. */
export function horariosDoDia(dia: Date, agora: Date, antecedenciaMin = ANTECEDENCIA_PADRAO_MIN, passo = PASSO_HORARIO_MIN): HorarioOpcao[] {
  const minimo = agora.getTime() + antecedenciaMin * 60_000;
  const out: HorarioOpcao[] = [];
  for (let m = 0; m < 24 * 60; m += passo) {
    const t = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), Math.floor(m / 60), m % 60);
    if (t.getTime() < minimo) continue;
    out.push({ hora: t.getHours(), minuto: t.getMinutes(), rotulo: `${dois(t.getHours())}:${dois(t.getMinutes())}` });
  }
  return out;
}

/** Instante agendado (horário local do aparelho) em ISO 8601 — o mesmo vai na estimativa e no agendamento. */
export function montarAgendadoPara(dia: Date, hora: number, minuto: number): string {
  return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), hora, minuto, 0, 0).toISOString();
}

const MENSAGENS_POR_CODIGO: Record<string, string> = {
  CATEGORIA_NAO_AGENDAVEL: 'Esta categoria não aceita agendamento. Escolha outra categoria.',
  CATEGORIA_OBRIGATORIA_AGENDAMENTO: 'Escolha a categoria para agendar a corrida.',
  AGENDAMENTO_DESATIVADO: 'Esta cidade não está aceitando corridas agendadas no momento.',
  FORA_DA_AREA_DE_COBERTURA: 'Origem ou destino fora da área atendida.',
};

/** Mensagem para o passageiro a partir do erro da API (code conhecido > message do servidor > genérica). */
export function mensagemErroAgendamento(err: any): string {
  const body = err?.response?.data;
  const code: string | undefined = body?.code ?? body?.message?.code;
  if (code === 'AGENDAMENTO_ANTECEDENCIA') {
    const msg = typeof body?.message === 'string' ? body.message : body?.message?.message;
    return msg ?? 'Horário fora da janela de agendamento.';
  }
  if (code && MENSAGENS_POR_CODIGO[code]) return MENSAGENS_POR_CODIGO[code];
  const msg = body?.message;
  if (typeof msg === 'string') return msg;
  if (Array.isArray(msg) && typeof msg[0] === 'string') return msg[0];
  return 'Não foi possível agendar a corrida agora. Tente novamente.';
}

export const ROTULO_STATUS: Record<StatusAgendamento, string> = {
  AGENDADA: 'Agendada', CONFIRMADA: 'Confirmada', EM_EXECUCAO: 'Em andamento',
  FINALIZADA: 'Concluída', CANCELADA: 'Cancelada',
};

/** "qua, 12/11 às 14:30" a partir do instante (ou de data/hora de Brasília nos antigos). */
export function rotuloQuando(a: Pick<AgendamentoDto, 'agendadoPara' | 'data' | 'hora'>): string {
  if (a.agendadoPara) {
    const d = new Date(a.agendadoPara);
    return `${DIAS_SEMANA[d.getDay()]}, ${dois(d.getDate())}/${dois(d.getMonth() + 1)} às ${dois(d.getHours())}:${dois(d.getMinutes())}`;
  }
  const [y, m, dd] = a.data.split('-');
  return `${dd}/${m}/${y} às ${a.hora.slice(0, 5)}`;
}

/** Próximos (agendada/confirmada/em execução) primeiro, do mais cedo ao mais tarde; o resto depois. */
export function ordenarAgendamentos(lista: AgendamentoDto[]): AgendamentoDto[] {
  const ativo = (a: AgendamentoDto) => a.status === 'AGENDADA' || a.status === 'CONFIRMADA' || a.status === 'EM_EXECUCAO';
  const quando = (a: AgendamentoDto) => (a.agendadoPara ? new Date(a.agendadoPara).getTime() : new Date(`${a.data}T${a.hora}`).getTime());
  return [...lista].sort((a, b) => {
    if (ativo(a) !== ativo(b)) return ativo(a) ? -1 : 1;
    return ativo(a) ? quando(a) - quando(b) : quando(b) - quando(a);
  });
}
