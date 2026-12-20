// Histórico de Atividades dos motoristas — catálogo único dos eventos que a
// tela mostra. A origem é o audit log (append-only, hash-chain): cada ação
// gravada com resource 'motorista' / 'motoristas' / 'motorista_categorias'
// cai num GRUPO (filtro em chips no painel) e ganha um rótulo legível.
// Ação nova que ainda não está aqui aparece em "Outros" com o nome humanizado
// — nunca some do histórico.

export const RECURSOS_ATIVIDADE_MOTORISTA = ['motorista', 'motoristas', 'motorista_categorias'] as const;

export type GrupoAtividade = 'CADASTRO' | 'DOCUMENTOS' | 'STATUS' | 'DADOS' | 'CATEGORIAS' | 'FINANCEIRO' | 'ACESSOS' | 'OUTROS';

export const GRUPOS_ATIVIDADE: GrupoAtividade[] = ['CADASTRO', 'DOCUMENTOS', 'STATUS', 'DADOS', 'CATEGORIAS', 'FINANCEIRO', 'ACESSOS', 'OUTROS'];

/**
 * Acessos (visualização de documento) são trilha de LGPD, de alto volume e
 * pouco interesse operacional: ficam fora do "Tudo" e só aparecem quando o
 * grupo é escolhido explicitamente.
 */
export const GRUPOS_FORA_DO_PADRAO: GrupoAtividade[] = ['ACESSOS'];

export const CATALOGO_ATIVIDADES: Record<string, { rotulo: string; grupo: GrupoAtividade }> = {
  CADASTRO: { rotulo: 'Cadastro pelo painel', grupo: 'CADASTRO' },
  CADASTRO_AUTOATENDIMENTO: { rotulo: 'Autocadastro pelo app', grupo: 'CADASTRO' },
  CADASTRO_COMPLETADO_APP: { rotulo: 'Cadastro completado no app', grupo: 'CADASTRO' },
  ACESSO_APP_GERADO: { rotulo: 'Acesso ao app gerado', grupo: 'CADASTRO' },
  REFERRAL_COMPARTILHADO: { rotulo: 'Indicação compartilhada', grupo: 'CADASTRO' },

  UPLOAD_DOCUMENTO: { rotulo: 'Documento enviado', grupo: 'DOCUMENTOS' },
  APROVACAO: { rotulo: 'Documento aprovado', grupo: 'DOCUMENTOS' },
  REPROVACAO: { rotulo: 'Documento reprovado', grupo: 'DOCUMENTOS' },

  INICIO_ANALISE: { rotulo: 'Análise iniciada', grupo: 'STATUS' },
  DRIVER_APPROVED: { rotulo: 'Cadastro aprovado', grupo: 'STATUS' },
  DRIVER_ACTIVATED: { rotulo: 'Motorista reativado', grupo: 'STATUS' },
  REPROVACAO_CADASTRO: { rotulo: 'Cadastro reprovado', grupo: 'STATUS' },
  BLOQUEIO: { rotulo: 'Bloqueio', grupo: 'STATUS' },
  SUSPENSAO: { rotulo: 'Suspensão', grupo: 'STATUS' },
  ADVERTENCIA: { rotulo: 'Advertência', grupo: 'STATUS' },

  ALTERACAO_CADASTRAL: { rotulo: 'Dados alterados pelo painel', grupo: 'DADOS' },
  PERFIL_ATUALIZADO: { rotulo: 'Perfil atualizado no app', grupo: 'DADOS' },
  FOTO_PERFIL_ATUALIZADA: { rotulo: 'Foto de perfil atualizada', grupo: 'DADOS' },
  FOTO_PERFIL_REMOVIDA: { rotulo: 'Foto de perfil removida', grupo: 'DADOS' },
  TELEFONE_TROCA_SOLICITADA: { rotulo: 'Troca de telefone solicitada', grupo: 'DADOS' },
  TELEFONE_ATUALIZADO: { rotulo: 'Telefone atualizado', grupo: 'DADOS' },
  EMAIL_TROCA_SOLICITADA: { rotulo: 'Troca de e-mail solicitada', grupo: 'DADOS' },
  EMAIL_ATUALIZADO: { rotulo: 'E-mail atualizado', grupo: 'DADOS' },
  MENSAGEM_ENVIADA: { rotulo: 'Mensagem enviada ao motorista', grupo: 'DADOS' },

  TROCA_CATEGORIA: { rotulo: 'Categorias alteradas', grupo: 'CATEGORIAS' },
  PROGRESSAO_CATEGORIA_CONCEDIDA: { rotulo: 'Categoria liberada manualmente', grupo: 'CATEGORIAS' },
  PROGRESSAO_CATEGORIA_REMOVIDA: { rotulo: 'Categoria removida manualmente', grupo: 'CATEGORIAS' },
  PROGRESSAO_CATEGORIA_AUTOMATICA: { rotulo: 'Categoria devolvida ao automático', grupo: 'CATEGORIAS' },

  MOTORISTA_BLOQUEIO_DIVIDA: { rotulo: 'Bloqueio por dívida', grupo: 'FINANCEIRO' },

  VISUALIZACAO_DOCUMENTO: { rotulo: 'Documento visualizado', grupo: 'ACESSOS' },
};

/** Ações conhecidas de um grupo (OUTROS = nenhuma — é o complemento). */
export function acoesDoGrupo(grupo: GrupoAtividade): string[] {
  return Object.entries(CATALOGO_ATIVIDADES).filter(([, v]) => v.grupo === grupo).map(([k]) => k);
}

export function descreverAcao(acao: string): { rotulo: string; grupo: GrupoAtividade } {
  const conhecida = CATALOGO_ATIVIDADES[acao];
  if (conhecida) return conhecida;
  const humanizado = acao.toLowerCase().replace(/_/g, ' ');
  return { rotulo: humanizado.charAt(0).toUpperCase() + humanizado.slice(1), grupo: 'OUTROS' };
}
