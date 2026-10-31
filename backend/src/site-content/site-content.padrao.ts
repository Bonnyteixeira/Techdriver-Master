import { SECOES } from './site-content.secoes';

/** chave → conteúdo padrão de todas as seções (formato de site/content/padrao.json). */
export function padraoDoSite(): Record<string, Record<string, unknown>> {
  return Object.fromEntries(SECOES.map((s) => [s.chave, s.padrao]));
}
