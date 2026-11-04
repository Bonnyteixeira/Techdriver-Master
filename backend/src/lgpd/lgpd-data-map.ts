// ─── Mapa de Dados Pessoais (LGPD) — FONTE ÚNICA ─────────────────────────────
// Portabilidade (exportação) e Exclusão (anonimização) leem ESTE arquivo — não
// existe mais uma lista de tabelas em cada método. Antes (até 2026-09-25) o
// export e a anonimização tinham cada um a sua lista hardcoded de 4 tabelas e
// casavam `motoristas.id`/`passageiros.id` com o `users.id` do titular — que só
// coincidem para cadastros feitos pelo Painel; em todo autocadastro do app
// (motoristas.user_id ≠ motoristas.id) a anonimização não tocava o perfil e
// deixava CPF, CNH, endereço, chave PIX, foto e contatos de emergência
// intactos (provado na varredura real — scripts/audit/lgpd-sweep).
//
// Conjuntos de identificadores de um titular (resolvidos em LgpdService):
//   U = users.id                     (conta de login)
//   M = motoristas.id                (perfis de motorista: user_id = U ou id = U)
//   P = passageiros.id               (perfis de passageiro: idem)
//   H = hr_employees.id              (vínculo de RH: user_id = U)
//   TODOS = U ∪ M ∪ P                (colunas que aceitam qualquer um dos três)
//
// Ações:
//   ANONIMIZAR — o registro fica (integridade referencial/histórico), os campos
//                de dado pessoal viram NULL/placeholder (`set`).
//   EXCLUIR    — o registro some (dado sem finalidade após a exclusão).
//   RETER      — o registro fica por BASE LEGAL explícita (LGPD art. 16), só
//                pseudonimizado pelo vínculo com o perfil já anonimizado;
//                `set` opcional limpa campos de texto livre do próprio titular.
//
// Toda coluna do schema que referencia uma pessoa tem de estar numa `chave`
// abaixo OU em REFERENCIAS_CLASSIFICADAS com o motivo — a varredura
// (scripts/audit/lgpd-sweep/coverage.mjs) falha se aparecer uma coluna nova
// não classificada, então uma tabela nova com dado pessoal não passa
// despercebida.

// V = veículos dos perfis de motorista do titular (veiculos.motorista_id ∈ M) —
// para tabelas que pendem do veículo, não da pessoa (ex.: veiculo_fotos).
export type ConjuntoTitular = 'U' | 'M' | 'P' | 'H' | 'V' | 'TODOS';
export type AcaoPii = 'ANONIMIZAR' | 'EXCLUIR' | 'RETER';

export interface RegraPii {
  tabela: string;
  chaves: Array<{ coluna: string; conjunto: ConjuntoTitular }>;
  categoria: string;
  // Colunas devolvidas na portabilidade. Nunca inclui segredo (hash de senha,
  // segredo MFA, refresh token, token de gateway, hash de OTP). null = a
  // tabela só guarda vínculo técnico, nada a exportar.
  exportar: string[] | null;
  // Teto de linhas no export (trilhas volumosas, ex.: GPS). O JSON marca
  // `truncado: true` quando o teto é atingido — nunca corta em silêncio.
  limiteExport?: number;
  acao: AcaoPii;
  // SQL de SET. `$2` = rótulo anônimo do titular; `id` = PK da própria linha.
  set?: Record<string, string>;
  baseLegal?: string;
}

const ANON = '$2';
const EMAIL_ANON = `'anon-' || id::text || '@excluido.invalid'`;

// Obrigações legais citadas nas regras RETER.
const BL_FISCAL = 'Art. 16, I — obrigação legal: registros fiscais/contábeis e de pagamento (CTN arts. 173/195, 5 anos)';
const BL_SEGURANCA = 'Art. 7º, VI e IX / art. 16, I — segurança de passageiros e motoristas e exercício regular de direitos em processo';
const BL_CONSENTIMENTO = 'Art. 8º, §2º — ônus da prova do consentimento é do controlador';
const BL_REGISTRO_OPERACOES = 'Art. 37 LGPD + Marco Civil art. 15 — registro das operações de tratamento e de acesso (trilha imutável)';
const BL_SAC = 'Art. 16, I — Decreto 11.034/2022 (SAC): histórico de atendimento ao consumidor';
const BL_TRABALHISTA = 'Art. 16, I — obrigação trabalhista/previdenciária (CLT, eSocial)';
const BL_VINCULO = 'Só vínculo técnico por id (sem dado pessoal próprio) — pseudonimizado pela anonimização do perfil';

export const MAPA_DADOS_PESSOAIS: RegraPii[] = [
  // ── Perfis ────────────────────────────────────────────────────────────────
  {
    tabela: 'users', chaves: [{ coluna: 'id', conjunto: 'U' }], categoria: 'Conta de acesso',
    exportar: ['id', 'tenant_id', 'name', 'email', 'phone', 'role', 'status', 'mfa_enabled', 'biometric_enabled',
      'last_login_at', 'last_biometric_login_at', 'preferred_language', 'preferred_theme', 'created_at', 'updated_at'],
    acao: 'ANONIMIZAR',
    set: {
      name: ANON, email: EMAIL_ANON, phone: 'NULL',
      // Hash inválido de propósito: nenhuma senha confere, a conta morre.
      password_hash: `'ANONIMIZADO'`, mfa_secret: 'NULL', mfa_enabled: 'false',
      refresh_token: 'NULL', reset_password_token: 'NULL', reset_password_expiry: 'NULL',
      fcm_token: 'NULL', fcm_token_updated_at: 'NULL', last_device_id: 'NULL',
      biometric_enabled: 'false', biometric_secret_hash: 'NULL', permissoes: 'NULL',
      // Revoga todo JWT já emitido (jwt.strategy compara token_version).
      token_version: 'token_version + 1', status: `'INATIVO'`, deleted_at: 'COALESCE(deleted_at, now())',
    },
  },
  {
    tabela: 'motoristas', chaves: [{ coluna: 'id', conjunto: 'M' }], categoria: 'Perfil de motorista',
    exportar: ['id', 'tenant_id', 'name', 'email', 'phone', 'phone_secondary', 'cpf', 'birth_date', 'sexo', 'estado_civil',
      'nacionalidade', 'cnh_number', 'cnh_category', 'cnh_expiry', 'address', 'address_number', 'address_complement',
      'neighborhood', 'city', 'state', 'zip_code', 'country', 'pix_key', 'pix_key_type', 'bank', 'agency', 'account',
      'account_type', 'status', 'rating', 'total_rides', 'balance', 'referral_code', 'contract_accepted_at',
      'contract_accepted_ip', 'created_at', 'updated_at'],
    acao: 'ANONIMIZAR',
    set: {
      name: ANON, email: EMAIL_ANON, phone: 'NULL', phone_secondary: 'NULL', cpf: 'NULL', birth_date: 'NULL',
      sexo: 'NULL', estado_civil: 'NULL', nacionalidade: 'NULL', cnh_number: 'NULL', cnh_category: 'NULL',
      cnh_expiry: 'NULL', profile_photo_url: 'NULL', cnh_front_url: 'NULL', cnh_back_url: 'NULL',
      address_proof_url: 'NULL', address: 'NULL', address_number: 'NULL', address_complement: 'NULL',
      neighborhood: 'NULL', zip_code: 'NULL', pix_key: 'NULL', pix_key_type: 'NULL', bank: 'NULL', agency: 'NULL',
      account: 'NULL', account_type: 'NULL', contract_accepted_ip: 'NULL', fcm_token: 'NULL', suspension_reason: 'NULL',
      referral_code: 'NULL', referred_by_code: 'NULL', pending_phone: 'NULL', phone_otp_hash: 'NULL',
      phone_otp_expires_at: 'NULL', pending_email: 'NULL', email_otp_hash: 'NULL', email_otp_expires_at: 'NULL',
      online_status: 'NULL', status: `'INATIVO'`, deleted_at: 'COALESCE(deleted_at, now())',
    },
  },
  {
    tabela: 'passageiros', chaves: [{ coluna: 'id', conjunto: 'P' }], categoria: 'Perfil de passageiro',
    exportar: ['id', 'tenant_id', 'name', 'email', 'phone', 'cpf', 'birth_date', 'address', 'address_number',
      'address_complement', 'neighborhood', 'city', 'state', 'zip_code', 'country', 'status', 'rating', 'total_rides',
      'balance', 'referral_code', 'metodo_pagamento_padrao', 'origem_cadastro', 'created_at', 'updated_at'],
    acao: 'ANONIMIZAR',
    set: {
      name: ANON, email: EMAIL_ANON, phone: 'NULL', cpf: 'NULL', birth_date: 'NULL', profile_photo_url: 'NULL',
      address: 'NULL', address_number: 'NULL', address_complement: 'NULL', neighborhood: 'NULL', zip_code: 'NULL',
      fcm_token: 'NULL', block_reason: 'NULL', referral_code: 'NULL', referred_by: 'NULL', pending_phone: 'NULL',
      phone_otp_hash: 'NULL', phone_otp_expires_at: 'NULL', pending_email: 'NULL', email_otp_hash: 'NULL',
      email_otp_expires_at: 'NULL', status: `'INATIVO'`, deleted_at: 'COALESCE(deleted_at, now())',
    },
  },
  {
    tabela: 'hr_employees', chaves: [{ coluna: 'user_id', conjunto: 'U' }], categoria: 'Cadastro de funcionário (RH)',
    exportar: ['id', 'nome', 'cpf', 'rg', 'data_nascimento', 'sexo', 'estado_civil', 'telefone', 'celular', 'whatsapp',
      'email', 'email_acesso', 'cep', 'rua', 'numero', 'complemento', 'bairro', 'cidade', 'estado', 'matricula',
      'data_admissao', 'created_at'],
    acao: 'ANONIMIZAR',
    set: {
      nome: ANON, email: EMAIL_ANON, email_acesso: 'NULL', telefone: 'NULL', celular: 'NULL', whatsapp: 'NULL',
      // cpf é NOT NULL e tem índice único por tenant — placeholder único por linha.
      cpf: `substring('ANON-' || replace(id::text, '-', ''), 1, 20)`,
      rg: 'NULL', data_nascimento: 'NULL', foto: 'NULL', cep: 'NULL', rua: 'NULL', numero: 'NULL',
      complemento: 'NULL', bairro: 'NULL', cidade: 'NULL', estado: 'NULL',
    },
  },
  {
    tabela: 'accounting_users', chaves: [{ coluna: 'user_id', conjunto: 'U' }], categoria: 'Usuário contábil',
    exportar: ['id', 'nome', 'cargo', 'email', 'telefone', 'status', 'created_at'],
    acao: 'ANONIMIZAR', set: { nome: ANON, email: EMAIL_ANON, telefone: 'NULL' },
  },

  // ── Dados acessórios sem finalidade após a exclusão → EXCLUIR ─────────────
  {
    tabela: 'driver_emergency_contacts', chaves: [{ coluna: 'motorista_id', conjunto: 'M' }],
    categoria: 'Contatos de emergência (motorista)', exportar: ['nome', 'parentesco', 'telefone', 'created_at'], acao: 'EXCLUIR',
  },
  {
    tabela: 'passenger_emergency_contacts', chaves: [{ coluna: 'passageiro_id', conjunto: 'P' }],
    categoria: 'Contatos de emergência (passageiro)', exportar: ['nome', 'parentesco', 'telefone', 'created_at'], acao: 'EXCLUIR',
  },
  {
    tabela: 'passenger_favorite_places', chaves: [{ coluna: 'passenger_id', conjunto: 'P' }], categoria: 'Locais favoritos',
    exportar: ['tipo', 'label', 'address', 'lat', 'lng', 'categoria', 'observacoes', 'usage_count', 'last_used_at', 'created_at'],
    acao: 'EXCLUIR',
  },
  {
    tabela: 'driver_pix_keys', chaves: [{ coluna: 'driver_id', conjunto: 'M' }], categoria: 'Chaves PIX (motorista)',
    exportar: ['key_type', 'key_value', 'is_principal', 'created_at'], acao: 'EXCLUIR',
  },
  {
    tabela: 'passenger_pix_keys', chaves: [{ coluna: 'passenger_id', conjunto: 'P' }], categoria: 'Chaves PIX (passageiro)',
    exportar: ['key_type', 'key_value', 'is_principal', 'created_at'], acao: 'EXCLUIR',
  },
  {
    tabela: 'passenger_card_tokens', chaves: [{ coluna: 'passenger_id', conjunto: 'P' }], categoria: 'Cartões salvos',
    // gateway_token/gateway_customer_id são credenciais do gateway — não saem.
    exportar: ['tipo', 'brand', 'last4', 'exp_month', 'exp_year', 'holder_name', 'is_principal', 'created_at'], acao: 'EXCLUIR',
  },
  {
    tabela: 'driver_bank_accounts', chaves: [{ coluna: 'driver_id', conjunto: 'M' }], categoria: 'Contas bancárias',
    exportar: ['bank_code', 'bank_name', 'account_type', 'agency', 'account', 'account_digit', 'holder_name', 'holder_cpf',
      'is_principal', 'created_at'],
    acao: 'EXCLUIR',
  },
  {
    tabela: 'driver_documents', chaves: [{ coluna: 'motorista_id', conjunto: 'M' }], categoria: 'Documentos enviados (CNH etc.)',
    // arquivo_base64 (o próprio documento digitalizado) fica fora do JSON por
    // tamanho; os metadados identificam cada documento enviado.
    exportar: ['tipo_documento_id', 'arquivo_nome', 'status', 'validade', 'motivo_reprovacao', 'created_at'], acao: 'EXCLUIR',
  },
  {
    tabela: 'tracking_locations', chaves: [{ coluna: 'driver_id', conjunto: 'M' }], categoria: 'Trilha de GPS',
    exportar: ['ride_id', 'latitude', 'longitude', 'speed', 'heading', 'recorded_at'], limiteExport: 5000, acao: 'EXCLUIR',
  },
  {
    tabela: 'notifications', chaves: [{ coluna: 'user_id', conjunto: 'TODOS' }], categoria: 'Notificações recebidas',
    exportar: ['title', 'body', 'channel', 'is_read', 'read_at', 'created_at'], limiteExport: 2000, acao: 'EXCLUIR',
  },
  {
    tabela: 'help_article_favorites',
    chaves: [{ coluna: 'motorista_id', conjunto: 'M' }, { coluna: 'passageiro_id', conjunto: 'P' }],
    categoria: 'Artigos de ajuda favoritos', exportar: ['article_id', 'created_at'], acao: 'EXCLUIR',
  },
  {
    // Desafios de 2º fator do próprio autoatendimento de portabilidade.
    tabela: 'lgpd_export_challenges', chaves: [{ coluna: 'user_id', conjunto: 'U' }], categoria: 'Desafios de reautenticação LGPD',
    exportar: null, acao: 'EXCLUIR',
  },
  {
    tabela: 'help_article_feedback',
    chaves: [{ coluna: 'motorista_id', conjunto: 'M' }, { coluna: 'passageiro_id', conjunto: 'P' }],
    categoria: 'Avaliações de artigos de ajuda', exportar: ['article_id', 'util', 'created_at'], acao: 'EXCLUIR',
  },

  // ── Registros que ficam, com o dado pessoal removido → ANONIMIZAR ─────────
  {
    tabela: 'clientes_frequentes', chaves: [{ coluna: 'passageiro_id', conjunto: 'P' }], categoria: 'Cadastro na Central de Atendimento',
    exportar: ['nome', 'telefone', 'whatsapp', 'endereco_principal', 'endereco_secundario', 'observacoes', 'created_at'],
    acao: 'ANONIMIZAR',
    set: {
      nome: ANON, telefone: `substring('ANON-' || replace(id::text, '-', ''), 1, 20)`, whatsapp: 'NULL',
      endereco_principal: `'ANONIMIZADO'`, endereco_secundario: 'NULL', observacoes: 'NULL',
      ativo: 'false', deleted_at: 'COALESCE(deleted_at, now())',
    },
  },
  {
    tabela: 'atendimentos', chaves: [{ coluna: 'passageiro_id', conjunto: 'P' }], categoria: 'Atendimentos telefônicos',
    exportar: ['canal', 'cliente_nome', 'cliente_telefone', 'observacoes', 'status', 'created_at'],
    acao: 'ANONIMIZAR', set: { cliente_nome: ANON, cliente_telefone: `'ANONIMIZADO'`, observacoes: 'NULL' },
  },
  {
    tabela: 'security_panic_events', chaves: [{ coluna: 'motorista_id', conjunto: 'M' }], categoria: 'Botão de pânico (motorista)',
    exportar: ['corrida_id', 'lat', 'lng', 'data_hora', 'status'], acao: 'ANONIMIZAR', set: { motorista_nome: ANON },
  },
  {
    tabela: 'security_panic_events', chaves: [{ coluna: 'passageiro_id', conjunto: 'P' }], categoria: 'Botão de pânico (passageiro)',
    exportar: ['corrida_id', 'lat', 'lng', 'data_hora', 'status'], acao: 'ANONIMIZAR', set: { passageiro_nome: ANON },
  },
  {
    tabela: 'security_blocks', chaves: [{ coluna: 'alvo_id', conjunto: 'TODOS' }], categoria: 'Bloqueios de segurança',
    exportar: ['alvo_tipo', 'motivo', 'ativo', 'criado_em', 'encerrado_em'], acao: 'ANONIMIZAR', set: { alvo_nome: ANON },
  },
  {
    tabela: 'security_frauds', chaves: [{ coluna: 'alvo_id', conjunto: 'TODOS' }], categoria: 'Alertas de fraude',
    exportar: ['tipo', 'nivel_risco', 'status', 'detectado_em'], acao: 'ANONIMIZAR', set: { alvo_nome: ANON },
  },
  {
    tabela: 'ticket_messages', chaves: [{ coluna: 'author_id', conjunto: 'TODOS' }], categoria: 'Mensagens em chamados de suporte',
    exportar: ['ticket_id', 'content', 'created_at'], limiteExport: 2000, acao: 'ANONIMIZAR', set: { author_name: ANON },
  },
  {
    tabela: 'wallets', chaves: [{ coluna: 'owner_id', conjunto: 'TODOS' }], categoria: 'Carteira digital',
    exportar: ['owner_type', 'balance', 'balance_blocked', 'pix_key', 'created_at'], acao: 'ANONIMIZAR', set: { pix_key: 'NULL' },
  },
  {
    tabela: 'veiculos', chaves: [{ coluna: 'motorista_id', conjunto: 'M' }], categoria: 'Veículos',
    exportar: ['placa', 'renavam', 'chassi', 'marca', 'modelo', 'ano', 'cor', 'categoria', 'status', 'created_at'],
    // Placa/RENAVAM/chassi ficam (veículo que prestou o serviço — registro
    // regulatório/fiscal das corridas); fotos e documentos digitalizados saem.
    // deleted_at libera a placa pra um novo cadastro (índice único parcial).
    acao: 'ANONIMIZAR', baseLegal: BL_FISCAL,
    set: { foto_url: 'NULL', crlv_url: 'NULL', vistoria_url: 'NULL', block_reason: 'NULL', deleted_at: 'COALESCE(deleted_at, now())' },
  },
  {
    // Fotos adicionais do veículo (traseira, laterais, interna) — mesmo
    // tratamento da foto principal acima: saem na exclusão.
    tabela: 'veiculo_fotos', chaves: [{ coluna: 'veiculo_id', conjunto: 'V' }], categoria: 'Fotos do veículo',
    exportar: ['tipo', 'nome', 'mime', 'tamanho', 'created_at'], acao: 'EXCLUIR',
  },
  {
    tabela: 'ratings', chaves: [{ coluna: 'from_user_id', conjunto: 'TODOS' }], categoria: 'Avaliações feitas',
    exportar: ['ride_id', 'target', 'score', 'comment', 'created_at'], acao: 'ANONIMIZAR', set: { comment: 'NULL' },
  },

  // ── Retidos por base legal (pseudonimizados pelo perfil anonimizado) ──────
  {
    tabela: 'corridas', chaves: [{ coluna: 'passageiro_id', conjunto: 'P' }, { coluna: 'motorista_id', conjunto: 'M' }],
    categoria: 'Corridas',
    exportar: ['id', 'status', 'origem_endereco', 'origem_lat', 'origem_lng', 'destino_endereco', 'destino_lat', 'destino_lng',
      'distancia_km', 'duracao_minutos', 'valor_total', 'pagamento_metodo', 'pagamento_status', 'rating_passageiro',
      'rating_motorista', 'comentario_passageiro', 'observacao_passageiro', 'created_at', 'finalizado_at', 'cancelado_at'],
    limiteExport: 10000,
    acao: 'RETER', baseLegal: BL_FISCAL,
    // Texto livre digitado pelo titular não é necessário ao registro fiscal.
    set: { comentario_passageiro: 'NULL', observacao_passageiro: 'NULL' },
  },
  {
    tabela: 'corridas_agendadas', chaves: [{ coluna: 'passageiro_id', conjunto: 'P' }, { coluna: 'motorista_id', conjunto: 'M' }],
    categoria: 'Corridas agendadas', exportar: ['data', 'hora', 'origem', 'destino', 'categoria', 'status', 'observacao', 'created_at'],
    acao: 'RETER', baseLegal: BL_FISCAL, set: { observacao: 'NULL' },
  },
  {
    tabela: 'corrida_mensagens', chaves: [{ coluna: 'motorista_id', conjunto: 'M' }], categoria: 'Mensagens na corrida',
    exportar: ['corrida_id', 'texto', 'created_at'], limiteExport: 2000, acao: 'RETER', baseLegal: BL_SEGURANCA,
  },
  {
    tabela: 'payments', chaves: [{ coluna: 'passenger_id', conjunto: 'P' }, { coluna: 'driver_id', conjunto: 'M' }],
    categoria: 'Pagamentos', exportar: ['ride_id', 'amount', 'method', 'status', 'refund_reason', 'created_at'],
    limiteExport: 10000, acao: 'RETER', baseLegal: BL_FISCAL,
  },
  {
    tabela: 'wallet_topups', chaves: [{ coluna: 'passenger_id', conjunto: 'P' }], categoria: 'Recargas de carteira',
    exportar: ['amount', 'status', 'created_at'], acao: 'RETER', baseLegal: BL_FISCAL,
  },
  {
    tabela: 'withdrawal_requests', chaves: [{ coluna: 'driver_id', conjunto: 'M' }], categoria: 'Saques',
    exportar: ['amount', 'pix_key', 'status', 'created_at', 'pago_em'], acao: 'RETER', baseLegal: BL_FISCAL,
  },
  {
    tabela: 'driver_daily_payments', chaves: [{ coluna: 'driver_id', conjunto: 'M' }], categoria: 'Diárias',
    exportar: null, acao: 'RETER', baseLegal: BL_FISCAL,
  },
  {
    tabela: 'driver_subscriptions', chaves: [{ coluna: 'driver_id', conjunto: 'M' }], categoria: 'Assinaturas de plano',
    exportar: null, acao: 'RETER', baseLegal: BL_FISCAL,
  },
  {
    tabela: 'driver_service_options', chaves: [{ coluna: 'driver_id', conjunto: 'M' }], categoria: 'Serviços opcionais do motorista',
    exportar: null, acao: 'EXCLUIR',
  },
  {
    tabela: 'consent_records', chaves: [{ coluna: 'user_id', conjunto: 'TODOS' }], categoria: 'Consentimentos',
    exportar: ['term_version', 'document_type', 'ip', 'consented_at'], acao: 'RETER', baseLegal: BL_CONSENTIMENTO,
  },
  {
    tabela: 'lgpd_requests', chaves: [{ coluna: 'user_id', conjunto: 'TODOS' }], categoria: 'Solicitações LGPD',
    exportar: ['request_type', 'status', 'protocolo', 'description', 'created_at', 'responded_at'],
    acao: 'RETER', baseLegal: BL_REGISTRO_OPERACOES,
  },
  {
    tabela: 'audit_logs', chaves: [{ coluna: 'user_id', conjunto: 'TODOS' }], categoria: 'Registro de acessos e operações',
    exportar: ['action', 'resource', 'ip', 'created_at'], limiteExport: 5000, acao: 'RETER', baseLegal: BL_REGISTRO_OPERACOES,
  },
  {
    tabela: 'siem_events', chaves: [{ coluna: 'user_id', conjunto: 'TODOS' }], categoria: 'Eventos de segurança da conta',
    exportar: ['action', 'ip', 'created_at'], limiteExport: 5000, acao: 'RETER', baseLegal: BL_REGISTRO_OPERACOES,
  },
  {
    tabela: 'support_tickets', chaves: [{ coluna: 'opened_by', conjunto: 'TODOS' }], categoria: 'Chamados de suporte',
    exportar: ['protocolo', 'subject', 'description', 'category', 'status', 'created_at', 'resolved_at'],
    acao: 'RETER', baseLegal: BL_SAC,
  },
  {
    // P1-09 — contestação de valor: tem efeito financeiro (reembolso/estorno).
    tabela: 'contestacoes_corrida', chaves: [{ coluna: 'passageiro_id', conjunto: 'P' }], categoria: 'Contestações de valor',
    exportar: ['corrida_id', 'motivo', 'descricao', 'valor_contestado', 'status', 'resposta', 'valor_reembolso', 'created_at'],
    acao: 'RETER', baseLegal: BL_FISCAL,
  },
  {
    tabela: 'gorjetas_corrida', chaves: [{ coluna: 'passageiro_id', conjunto: 'P' }, { coluna: 'motorista_id', conjunto: 'M' }],
    categoria: 'Gorjetas', exportar: ['corrida_id', 'valor', 'metodo', 'status', 'paga_at', 'created_at'],
    acao: 'RETER', baseLegal: BL_FISCAL,
  },
  {
    tabela: 'security_occurrences', chaves: [{ coluna: 'motorista_id', conjunto: 'M' }, { coluna: 'passageiro_id', conjunto: 'P' }],
    categoria: 'Ocorrências de segurança', exportar: ['numero', 'tipo', 'data', 'status', 'resumo'], acao: 'RETER', baseLegal: BL_SEGURANCA,
  },
  {
    tabela: 'driver_disciplinary_actions', chaves: [{ coluna: 'motorista_id', conjunto: 'M' }], categoria: 'Medidas disciplinares',
    exportar: ['tipo', 'motivo', 'data_inicial', 'data_final'], acao: 'RETER', baseLegal: BL_SEGURANCA,
  },
  {
    tabela: 'passenger_disciplinary_actions', chaves: [{ coluna: 'passageiro_id', conjunto: 'P' }], categoria: 'Medidas disciplinares',
    exportar: ['tipo', 'motivo', 'data_inicial', 'data_final'], acao: 'RETER', baseLegal: BL_SEGURANCA,
  },
  {
    tabela: 'payroll_entries', chaves: [{ coluna: 'funcionario_id', conjunto: 'H' }], categoria: 'Folha de pagamento',
    exportar: null, acao: 'RETER', baseLegal: BL_TRABALHISTA,
  },
  // Vínculos técnicos por id — nada pessoal na linha além do próprio id.
  ...([
    ['driver_online_sessions', 'motorista_id', 'M'],
    ['driver_referrals', 'referrer_motorista_id', 'M'],
    ['driver_referrals', 'referred_motorista_id', 'M'],
    ['passenger_referrals', 'referrer_passageiro_id', 'P'],
    ['passenger_referrals', 'referred_passageiro_id', 'P'],
    ['marketing_driver_bonus_rewards', 'motorista_id', 'M'],
    ['marketing_auto_promotion_dispatches', 'passageiro_id', 'P'],
    ['marketing_loyalty_redemptions', 'passageiro_id', 'P'],
    ['cupom_usos', 'passageiro_id', 'P'],
    ['cupons_vinculados', 'passageiro_id', 'P'],
    ['security_risk_overlays', 'alvo_id', 'TODOS'],
    ['ratings', 'to_user_id', 'TODOS'],
    ['conversation_members', 'user_id', 'U'],
    ['messages', 'sender_id', 'U'],
    ['motoristas', 'referred_by_driver_id', 'M'],
    ['support_team_members', 'funcionario_id', 'H'],
    ['hr_employees', 'gestor_responsavel_id', 'H'],
    ['hr_departments', 'gestor_responsavel_id', 'H'],
  ] as Array<[string, string, ConjuntoTitular]>).map(([tabela, coluna, conjunto]): RegraPii => ({
    tabela, chaves: [{ coluna, conjunto }], categoria: 'Vínculo técnico', exportar: null, acao: 'RETER', baseLegal: BL_VINCULO,
  })),
];

// Colunas que referenciam uma pessoa mas NÃO identificam o titular deste
// fluxo (outro tipo de titular, ou ação de operador interno registrada por
// obrigação de trilha). A varredura de cobertura exige que toda coluna de
// referência a pessoa esteja numa `chave` do mapa OU aqui.
export const REFERENCIAS_CLASSIFICADAS: Record<string, string> = {
  'veiculo_fotos.enviado_por': 'Trilha de operação: usuário do painel que enviou a foto (gestão da frota) — a foto em si sai pela regra de veiculo_fotos',
  'accounting_firms.user_id': 'Escritório contábil (PJ) — login da firma, não titular pessoa física',
  'accounting_exports.accounting_user_id': 'Trilha de operação do escritório contábil (B2B)',
  'accounting_packages.accounting_user_id': 'Trilha de operação do escritório contábil (B2B)',
  'accounting_requests.accounting_user_id': 'Trilha de operação do escritório contábil (B2B)',
  'accounting_requests.respondido_por_user_id': 'Operador interno — trilha de quem respondeu',
  'accounting_user_grants.accounting_user_id': 'Concessão de acesso do escritório (B2B)',
  'accounting_invites.aceito_por_user_id': 'Operador interno — trilha de convite',
  'accounting_invites.criado_por_user_id': 'Operador interno — trilha de convite',
  'atendimentos.operador_user_id': 'Operador interno que registrou o atendimento',
  'comunicados.autor_id': 'Operador interno — autor de comunicado corporativo',
  'contracts.created_by': 'Operador interno — trilha de criação do contrato',
  'controladoria_periodos.fechado_por': 'Operador interno — trilha contábil',
  'controladoria_periodos.reaberto_por': 'Operador interno — trilha contábil',
  'conversations.created_by': 'Operador interno — criador da conversa corporativa',
  'corridas.aprovacao_operacional_por': 'Operador interno — trilha de aprovação',
  'corporate_ride_requests.funcionario_id': 'Funcionário de empresa conveniada (corporate_employees) — titular sem conta na plataforma, controlador é a empresa cliente',
  'corporate_rides.funcionario_id': 'Idem corporate_ride_requests',
  'help_content_versions.user_id': 'Operador interno — editor de conteúdo de ajuda',
  'withdrawal_requests.aprovado_por': 'Operador interno — trilha de aprovação de saque',
  'support_tickets.assigned_to': 'Operador interno — atendente responsável',
  'leads.assigned_to': 'Operador interno — responsável comercial pelo lead',
  // Vínculo perfil → conta: é exatamente o que LgpdService.resolverTitular()
  // usa pra achar os perfis do titular (user_id = U OU id = U).
  'motoristas.user_id': 'Resolução do titular (resolverTitular) — perfil ligado à conta',
  'passageiros.user_id': 'Resolução do titular (resolverTitular) — perfil ligado à conta',
};

// Regex usado pela varredura de cobertura para achar colunas que referenciam
// pessoas no schema real (mesmo critério do levantamento de 2026-09-25).
export const REGEX_COLUNA_REFERENCIA_PESSOA =
  '(^|_)(user|motorista|passageiro|driver|passenger|author|operador|sender|referrer|referred|from_user|to_user|created_by|funcionario|alvo|owner|opened_by|assigned_to|autor|gestor_responsavel)(_id)?$|_user_id$|_por$|_por_id$|referred_by_driver_id$';
