// T-03 / P1-17 — modo offline do motorista. Antes "Cheguei", "Iniciar" e
// "Finalizar" sem rede simplesmente falhavam (ou eram engolidos) e o
// motorista ficava preso no card. Agora a ação vai para uma fila persistida
// (AsyncStorage) e é reenviada, em ordem, quando a conexão volta.
//
// Idempotência: as transições do servidor são UPDATEs condicionais pelo
// status de origem — reenviar uma ação que já foi aplicada responde 409
// ("o estado mudou"), tratado aqui como JÁ APLICADA (sucesso). A fila também
// não guarda duas vezes a mesma ação da mesma corrida.
//
// Núcleo puro (armazenamento e executor injetados) — testável no jest-expo.

export type TipoAcao = 'CHEGAR' | 'INICIAR' | 'FINALIZAR';

export interface AcaoPendente {
  id: string;
  corridaId: string;
  tipo: TipoAcao;
  payload: Record<string, unknown>;
  criadoEm: string;
  tentativas: number;
}

export interface Armazenamento {
  getItem(chave: string): Promise<string | null>;
  setItem(chave: string, valor: string): Promise<void>;
}

export type ResultadoEnvio = 'OK' | 'JA_APLICADA' | 'SEM_REDE' | 'RECUSADA';

export const CHAVE_FILA = 'techdriver.driver.filaAcoesCorrida.v1';

// Falha sem resposta = rede; 409 = transição já aplicada; outro 4xx = o
// servidor recusou de vez (ex.: PIN errado) — não adianta reenviar; 5xx =
// tenta de novo depois.
export function classificarFalha(err: unknown): ResultadoEnvio {
  const status = (err as { response?: { status?: number } })?.response?.status;
  if (status == null) return 'SEM_REDE';
  if (status === 409) return 'JA_APLICADA';
  if (status >= 500) return 'SEM_REDE';
  return 'RECUSADA';
}

export function ehFalhaDeRede(err: unknown): boolean {
  return classificarFalha(err) === 'SEM_REDE';
}

export async function lerFila(arm: Armazenamento): Promise<AcaoPendente[]> {
  try {
    const bruto = await arm.getItem(CHAVE_FILA);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

export async function enfileirar(
  arm: Armazenamento, acao: Omit<AcaoPendente, 'id' | 'criadoEm' | 'tentativas'>, agora: Date = new Date(),
): Promise<AcaoPendente[]> {
  const fila = await lerFila(arm);
  if (fila.some((a) => a.corridaId === acao.corridaId && a.tipo === acao.tipo)) return fila;
  const nova: AcaoPendente = {
    ...acao, id: `${acao.corridaId}:${acao.tipo}`, criadoEm: agora.toISOString(), tentativas: 0,
  };
  const proxima = [...fila, nova];
  await arm.setItem(CHAVE_FILA, JSON.stringify(proxima));
  return proxima;
}

export interface RelatorioProcessamento {
  enviadas: AcaoPendente[];
  recusadas: { acao: AcaoPendente; erro: unknown }[];
  pendentes: AcaoPendente[];
}

// Envia em ordem de chegada. Para no primeiro SEM_REDE (a ordem importa:
// "Iniciar" não pode passar à frente de "Cheguei").
export async function processarFila(
  arm: Armazenamento, executar: (acao: AcaoPendente) => Promise<unknown>,
): Promise<RelatorioProcessamento> {
  const fila = await lerFila(arm);
  const enviadas: AcaoPendente[] = [];
  const recusadas: { acao: AcaoPendente; erro: unknown }[] = [];
  let i = 0;
  for (; i < fila.length; i++) {
    const acao = fila[i];
    try {
      await executar(acao);
      enviadas.push(acao);
    } catch (err) {
      const r = classificarFalha(err);
      if (r === 'JA_APLICADA') { enviadas.push(acao); continue; }
      if (r === 'RECUSADA') { recusadas.push({ acao, erro: err }); continue; }
      fila[i] = { ...acao, tentativas: acao.tentativas + 1 };
      break;
    }
  }
  const pendentes = fila.slice(i);
  await arm.setItem(CHAVE_FILA, JSON.stringify(pendentes));
  return { enviadas, recusadas, pendentes };
}
