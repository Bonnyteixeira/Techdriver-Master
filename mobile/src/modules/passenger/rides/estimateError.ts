// RN-043 / P0-13 (e F2-08) — erro da estimativa visível na tela. Antes o
// RideRequestScreen fazia `.catch(() => setEstimate(null))`: fora da área,
// cerca sem embarque ou categoria inválida viravam um "—" mudo e o botão
// continuava habilitado até o create falhar na tela seguinte.

export type TipoErroEstimativa = 'FORA_DA_AREA' | 'REGIAO_BLOQUEADA' | 'OUTRO';

export interface ErroEstimativa {
  tipo: TipoErroEstimativa;
  mensagem: string;
}

const MENSAGEM_FORA_DA_AREA = 'Ainda não atendemos este local de embarque. Escolha um ponto dentro da área de atendimento.';
const MENSAGEM_GENERICA = 'Não foi possível calcular o valor agora. Verifique a conexão e tente novamente.';

/** Traduz a falha de POST /corridas/estimar num estado que a tela consegue mostrar. */
export function classificarErroEstimativa(err: any): ErroEstimativa {
  const data = err?.response?.data;
  const code = data?.code ?? data?.message?.code;
  const texto = typeof data?.message === 'string' ? data.message : data?.message?.message;
  if (code === 'FORA_DA_AREA_DE_COBERTURA') return { tipo: 'FORA_DA_AREA', mensagem: texto ?? MENSAGEM_FORA_DA_AREA };
  // 409 das cercas (sem embarque/desembarque) e da área de risco.
  if (err?.response?.status === 409 && texto) return { tipo: 'REGIAO_BLOQUEADA', mensagem: texto };
  if (err?.response?.status === 400 && texto) return { tipo: 'OUTRO', mensagem: texto };
  return { tipo: 'OUTRO', mensagem: MENSAGEM_GENERICA };
}

/** Com esse erro, o passageiro pode seguir para a confirmação? Fora da área/bloqueio: não. */
export function bloqueiaSolicitacao(erro: ErroEstimativa | null): boolean {
  return !!erro && (erro.tipo === 'FORA_DA_AREA' || erro.tipo === 'REGIAO_BLOQUEADA');
}
