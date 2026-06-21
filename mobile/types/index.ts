// ─── Tipos globais TechDriver Mobile ─────────────────────────────────────────

// ── Usuário ──────────────────────────────────────────────────────────────────

export type PerfilUsuario = 'PASSENGER' | 'DRIVER';

export type ModoAtivo = 'passageiro' | 'motorista';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  telefone: string;
  cpf: string;
  foto?: string;
  perfilAtivo: ModoAtivo;
  possuiPerfilMotorista: boolean;
  tenantId: string;
  cidadeId: string;
  cidade: string;
  avaliacao: number;
  criadoEm: string;
}

// ── Autenticação ─────────────────────────────────────────────────────────────

export interface RespostaLogin {
  accessToken: string;
  refreshToken: string;
  usuario: Usuario;
}

export interface DadosCadastro {
  nome: string;
  email: string;
  telefone: string;
  cpf: string;
  senha: string;
  cidadeId: string;
}

// ── Cidade ───────────────────────────────────────────────────────────────────

export interface Cidade {
  id: string;
  nome: string;
  estado: string;
  uf: string;
  ativa: boolean;
}

export interface Estado {
  uf: string;
  nome: string;
}

// ── Corrida ──────────────────────────────────────────────────────────────────

export type StatusCorrida =
  | 'BUSCANDO_MOTORISTA'
  | 'MOTORISTA_ACEITO'
  | 'MOTORISTA_A_CAMINHO'
  | 'PASSAGEIRO_EMBARCADO'
  | 'EM_ANDAMENTO'
  | 'CONCLUIDA'
  | 'CANCELADA';

export type CategoriaCorrida =
  | 'ECONOMICO'
  | 'CONFORT'
  | 'MOTOTAXI'
  | 'ENTREGA'
  | 'AGENDADA';

export type FormaPagamento = 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO';

export interface Coordenada {
  latitude: number;
  longitude: number;
}

export interface Endereco {
  logradouro: string;
  numero?: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep?: string;
  coordenadas: Coordenada;
}

export interface CorridaEstimativa {
  distanciaKm: number;
  tempoMinutos: number;
  valorEstimado: number;
  categoria: CategoriaCorrida;
}

export interface Corrida {
  id: string;
  status: StatusCorrida;
  passageiroId: string;
  motoristaId?: string;
  motoristaNome?: string;
  motoristaFoto?: string;
  motoristaAvaliacao?: number;
  veiculoModelo?: string;
  veiculoPlaca?: string;
  veiculoCor?: string;
  origem: Endereco;
  destino: Endereco;
  categoria: CategoriaCorrida;
  formaPagamento: FormaPagamento;
  distanciaKm: number;
  tempoMinutos: number;
  valorEstimado: number;
  valorFinal?: number;
  localizacaoMotorista?: Coordenada;
  iniciadaEm?: string;
  finalizadaEm?: string;
  criadaEm: string;
}

export interface HistoricoCorrida {
  id: string;
  status: StatusCorrida;
  origemNome: string;
  destinoNome: string;
  valorFinal: number;
  distanciaKm: number;
  avaliacaoPassageiro?: number;
  avaliacaoMotorista?: number;
  criadaEm: string;
}

// ── Carteira ─────────────────────────────────────────────────────────────────

export type TipoTransacao = 'CREDITO' | 'DEBITO' | 'SAQUE' | 'ESTORNO';

export interface Transacao {
  id: string;
  tipo: TipoTransacao;
  descricao: string;
  valor: number;
  saldoApos: number;
  criadoEm: string;
}

export interface Carteira {
  saldoDisponivel: number;
  saldoPendente: number;
  totalGanhoMes: number;
  totalCorridas: number;
  transacoes: Transacao[];
}

// ── Motorista ────────────────────────────────────────────────────────────────

export type StatusMotorista = 'ONLINE' | 'OFFLINE' | 'OCUPADO';

export type StatusAprovacao =
  | 'PENDENTE'
  | 'EM_ANALISE'
  | 'APROVADO'
  | 'REJEITADO'
  | 'SUSPENSO'
  | 'BLOQUEADO';

export interface Veiculo {
  id: string;
  modelo: string;
  marca: string;
  ano: number;
  placa: string;
  cor: string;
  categoria: CategoriaCorrida[];
}

export interface PerfilMotorista {
  statusAprovacao: StatusAprovacao;
  statusOperacional: StatusMotorista;
  avaliacao: number;
  totalCorridas: number;
  totalGanhoMes: number;
  veiculo?: Veiculo;
  documentosEnviados: boolean;
  cnhValidade?: string;
}

// ── Avaliação ────────────────────────────────────────────────────────────────

export interface DadosAvaliacao {
  corridaId: string;
  nota: number;
  comentario?: string;
}

// ── Notificação ──────────────────────────────────────────────────────────────

export type TipoNotificacao =
  | 'CORRIDA'
  | 'PAGAMENTO'
  | 'APROVACAO'
  | 'PROMOCAO'
  | 'SISTEMA';

export interface Notificacao {
  id: string;
  tipo: TipoNotificacao;
  titulo: string;
  corpo: string;
  lida: boolean;
  dados?: Record<string, unknown>;
  criadaEm: string;
}
