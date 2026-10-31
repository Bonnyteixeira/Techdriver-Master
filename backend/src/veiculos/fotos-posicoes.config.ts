/**
 * Posições de foto do veículo — CONFIGURAÇÃO DA PLATAFORMA (fonte única).
 *
 * A quantidade e o nome das fotos são decididos aqui, não pelo cadastro:
 * o painel monta o formulário, a galeria e o contador "X de N posições" a
 * partir de GET /veiculos/fotos/posicoes, e o backend recusa qualquer posição
 * fora desta lista. Para mudar a quantidade de fotos, edite só esta lista —
 * sem migration (o banco valida apenas o formato do código) e sem tocar no
 * frontend.
 *
 * Regras:
 *  - `tipo`: código estável, MAIÚSCULAS/dígitos/_ (2–20), nunca reaproveitado
 *    com outro significado (é a chave gravada em veiculo_fotos.tipo).
 *  - Exatamente UMA posição `principal`: é a foto em `veiculos.foto_url`, a
 *    mesma que o app do passageiro e a listagem exibem.
 *  - Remover uma posição esconde as fotos dela (continuam no banco até a
 *    exclusão do veículo/LGPD); adicionar uma posição não exige nada além daqui.
 */
export interface PosicaoFotoVeiculo {
  tipo: string;
  rotulo: string;
  principal?: boolean;
}

export const POSICOES_FOTO_VEICULO: readonly PosicaoFotoVeiculo[] = [
  { tipo: 'FRONTAL', rotulo: 'Frontal', principal: true },
  { tipo: 'TRASEIRA', rotulo: 'Traseira' },
  { tipo: 'LATERAL_DIREITA', rotulo: 'Lateral direita' },
  { tipo: 'LATERAL_ESQUERDA', rotulo: 'Lateral esquerda' },
  { tipo: 'INTERNA', rotulo: 'Interna' },
];

/** Formato aceito para o código da posição (o mesmo CHECK do banco). */
export const FORMATO_TIPO_FOTO = /^[A-Z][A-Z0-9_]{1,19}$/;

/** Posições guardadas na galeria (todas menos a principal, que é veiculos.foto_url). */
export const tiposDaGaleria = (posicoes: readonly PosicaoFotoVeiculo[] = POSICOES_FOTO_VEICULO): string[] =>
  posicoes.filter((p) => !p.principal).map((p) => p.tipo);

/** Falha cedo (na subida da API) se a configuração estiver inconsistente. */
export function validarPosicoesFoto(posicoes: readonly PosicaoFotoVeiculo[] = POSICOES_FOTO_VEICULO): void {
  const principais = posicoes.filter((p) => p.principal).length;
  if (principais !== 1) throw new Error(`POSICOES_FOTO_VEICULO: precisa de exatamente 1 posição principal (tem ${principais}).`);
  const vistos = new Set<string>();
  for (const p of posicoes) {
    if (!FORMATO_TIPO_FOTO.test(p.tipo)) throw new Error(`POSICOES_FOTO_VEICULO: código inválido "${p.tipo}".`);
    if (vistos.has(p.tipo)) throw new Error(`POSICOES_FOTO_VEICULO: código repetido "${p.tipo}".`);
    if (!p.rotulo?.trim()) throw new Error(`POSICOES_FOTO_VEICULO: posição "${p.tipo}" sem rótulo.`);
    vistos.add(p.tipo);
  }
}
