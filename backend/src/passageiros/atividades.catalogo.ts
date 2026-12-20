// Histórico de Atividades dos passageiros — catálogo único dos eventos que a
// tela mostra (motor em common/historico-atividades). Origem = audit log:
// resource 'passageiro' (cadastro, dados, status, sanções), 'passageiros'
// (indicação) e 'passenger_payment_method' (formas de pagamento no app).
// Ação nova que ainda não está aqui aparece em "Outros" — nunca some.
import { ConfigHistorico } from '../common/historico-atividades/historico-atividades';

/** Mesma ordem do predicado dos índices da migration 1700000298000. */
export const RECURSOS_ATIVIDADE_PASSAGEIRO = ['passageiro', 'passageiros', 'passenger_payment_method'] as const;

export type GrupoAtividadePassageiro = 'CADASTRO' | 'DADOS' | 'STATUS' | 'PAGAMENTO' | 'OUTROS';

export const GRUPOS_ATIVIDADE_PASSAGEIRO: GrupoAtividadePassageiro[] = ['CADASTRO', 'DADOS', 'STATUS', 'PAGAMENTO', 'OUTROS'];

export const CATALOGO_ATIVIDADES_PASSAGEIRO: ConfigHistorico<GrupoAtividadePassageiro>['catalogo'] = {
  CADASTRO: { rotulo: 'Cadastro pelo painel', grupo: 'CADASTRO' },
  CADASTRO_AUTOATENDIMENTO: { rotulo: 'Autocadastro pelo app', grupo: 'CADASTRO' },
  CADASTRO_COMPLETADO_APP: { rotulo: 'Cadastro completado no app', grupo: 'CADASTRO' },
  ACESSO_APP_GERADO: { rotulo: 'Acesso ao app gerado', grupo: 'CADASTRO' },
  REFERRAL_COMPARTILHADO: { rotulo: 'Indicação compartilhada', grupo: 'CADASTRO' },

  ALTERACAO_CADASTRAL: { rotulo: 'Dados alterados pelo painel', grupo: 'DADOS' },
  PERFIL_ATUALIZADO: { rotulo: 'Perfil atualizado no app', grupo: 'DADOS' },
  FOTO_PERFIL_ATUALIZADA: { rotulo: 'Foto de perfil atualizada', grupo: 'DADOS' },
  FOTO_PERFIL_REMOVIDA: { rotulo: 'Foto de perfil removida', grupo: 'DADOS' },
  TELEFONE_TROCA_SOLICITADA: { rotulo: 'Troca de telefone solicitada', grupo: 'DADOS' },
  TELEFONE_ATUALIZADO: { rotulo: 'Telefone atualizado', grupo: 'DADOS' },
  EMAIL_TROCA_SOLICITADA: { rotulo: 'Troca de e-mail solicitada', grupo: 'DADOS' },
  EMAIL_ATUALIZADO: { rotulo: 'E-mail atualizado', grupo: 'DADOS' },

  PASSENGER_BLOCKED: { rotulo: 'Bloqueio', grupo: 'STATUS' },
  PASSENGER_SUSPENDED: { rotulo: 'Suspensão', grupo: 'STATUS' },
  PASSENGER_ACTIVATED: { rotulo: 'Passageiro reativado', grupo: 'STATUS' },
  ADVERTENCIA: { rotulo: 'Advertência', grupo: 'STATUS' },
  SUSPENSAO: { rotulo: 'Suspensão', grupo: 'STATUS' },
  BLOQUEIO_PERMANENTE: { rotulo: 'Bloqueio permanente', grupo: 'STATUS' },
  EXCLUSAO: { rotulo: 'Cadastro excluído', grupo: 'STATUS' },

  PAYMENT_METHOD_DEFAULT_UPDATED: { rotulo: 'Forma de pagamento padrão alterada', grupo: 'PAGAMENTO' },
  PAYMENT_METHOD_CASH_PREFERENCE_UPDATED: { rotulo: 'Preferência por dinheiro alterada', grupo: 'PAGAMENTO' },
  PAYMENT_METHOD_PIX_KEY_CREATED: { rotulo: 'Chave Pix cadastrada', grupo: 'PAGAMENTO' },
  PAYMENT_METHOD_PIX_KEY_UPDATED: { rotulo: 'Chave Pix alterada', grupo: 'PAGAMENTO' },
  PAYMENT_METHOD_PIX_KEY_DELETED: { rotulo: 'Chave Pix removida', grupo: 'PAGAMENTO' },
  PAYMENT_METHOD_PIX_KEY_SET_PRINCIPAL: { rotulo: 'Chave Pix principal definida', grupo: 'PAGAMENTO' },
  PAYMENT_METHOD_CARD_TOKENIZED: { rotulo: 'Cartão cadastrado', grupo: 'PAGAMENTO' },
  PAYMENT_METHOD_CARD_DELETED: { rotulo: 'Cartão removido', grupo: 'PAGAMENTO' },
  PAYMENT_METHOD_CARD_SET_PRINCIPAL: { rotulo: 'Cartão principal definido', grupo: 'PAGAMENTO' },
};

const METODOS: Record<string, string> = { PIX: 'Pix', CARTAO: 'Cartão', CREDIT_CARD: 'Cartão', DINHEIRO: 'Dinheiro', CASH: 'Dinheiro', CARTEIRA: 'Carteira', WALLET: 'Carteira' };

/** Formas de pagamento não gravam `descricao` — monta um texto curto e sem dado sensível. */
function complementoPagamento(acao: string, meta: Record<string, unknown>): string | null {
  if (!acao.startsWith('PAYMENT_METHOD_')) return null;
  if (typeof meta.last4 === 'string') return `${typeof meta.brand === 'string' ? meta.brand.toUpperCase() : 'Cartão'} final ${meta.last4}`;
  if (typeof meta.keyType === 'string') return `Chave do tipo ${meta.keyType}`;
  if (typeof meta.metodo === 'string') return `Padrão: ${METODOS[meta.metodo.toUpperCase()] ?? meta.metodo}`;
  if (typeof meta.aceitaDinheiro === 'boolean') return meta.aceitaDinheiro ? 'Aceita pagar em dinheiro' : 'Não aceita pagar em dinheiro';
  return null;
}

export const HISTORICO_PASSAGEIROS: ConfigHistorico<GrupoAtividadePassageiro> = {
  tabela: 'passageiros',
  recursos: RECURSOS_ATIVIDADE_PASSAGEIRO,
  catalogo: CATALOGO_ATIVIDADES_PASSAGEIRO,
  grupos: GRUPOS_ATIVIDADE_PASSAGEIRO,
  foraDoPadrao: [],
  complemento: complementoPagamento,
};
