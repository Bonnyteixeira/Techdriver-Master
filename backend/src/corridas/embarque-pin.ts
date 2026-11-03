import { randomInt } from 'crypto';

// ─────────────────────────────────────────────────────────────────────────────
//  P0-20 / RN-060 — PIN (e código) de embarque.
//
//  O PIN existe para o motorista provar que embarcou a pessoa certa: só o
//  PASSAGEIRO o vê (GET /corridas/:id/motorista) e o MOTORISTA o digita em
//  PATCH /corridas/:id/iniciar. Antes o motorista lia o próprio PIN em
//  GET /corridas/:id (a entidade inteira ia no corpo) — a checagem não provava
//  nada. Agora nenhuma resposta da API para um DRIVER carrega estes campos
//  (OcultarSegredosEmbarqueInterceptor), e o PIN é gerado com CSPRNG.
//
//  Força bruta: PIN de 4 dígitos com tentativas ilimitadas cairia em minutos.
//  A cada PIN_MAX_TENTATIVAS erros o servidor sorteia um PIN novo (o
//  passageiro recebe `ride.pin_regenerated` e relê o valor) — junto com o
//  rate limit da rota, adivinhar deixa de ser viável e fica auditado.
// ─────────────────────────────────────────────────────────────────────────────

export const PIN_MAX_TENTATIVAS = 5;

/** Campos que nunca podem chegar ao app do motorista. */
export const CAMPOS_SEGREDO_EMBARQUE = ['pinEmbarque', 'codigoEmbarque', 'pinTentativas'] as const;

const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O/1/I — evita confusão na leitura

export function gerarPinEmbarque(): string {
  return String(randomInt(1000, 10000));
}

export function gerarCodigoEmbarque(): string {
  let codigo = '';
  for (let i = 0; i < 6; i++) codigo += ALFABETO_CODIGO[randomInt(0, ALFABETO_CODIGO.length)];
  return codigo;
}

/** Confere PIN/código informados pelo motorista contra os da corrida. */
export function conferirEmbarque(
  corrida: { exigePinEmbarque: boolean; pinEmbarque: string | null; exigeCodigoEmbarque: boolean; codigoEmbarque: string | null },
  pin?: string | null,
  codigo?: string | null,
): boolean {
  const pinOk = !corrida.exigePinEmbarque || (!!pin && pin.trim() === corrida.pinEmbarque);
  const codigoOk = !corrida.exigeCodigoEmbarque || (!!codigo && codigo.trim().toUpperCase() === corrida.codigoEmbarque);
  return pinOk && codigoOk;
}

const STATUS_ANTES_DO_EMBARQUE = ['MOTORISTA_ACEITO', 'MOTORISTA_A_CAMINHO', 'MOTORISTA_CHEGOU'];

export interface EmbarquePassageiroDto {
  exigePin: boolean;
  pin: string | null;
  exigeCodigo: boolean;
  codigo: string | null;
}

/** O que o passageiro vê do PIN/código: o valor só até o embarque. */
export function embarqueParaPassageiro(corrida: {
  status: string; exigePinEmbarque: boolean; pinEmbarque: string | null; exigeCodigoEmbarque: boolean; codigoEmbarque: string | null;
}): EmbarquePassageiroDto {
  const visivel = STATUS_ANTES_DO_EMBARQUE.includes(corrida.status);
  return {
    exigePin: !!corrida.exigePinEmbarque,
    pin: visivel && corrida.exigePinEmbarque ? corrida.pinEmbarque : null,
    exigeCodigo: !!corrida.exigeCodigoEmbarque,
    codigo: visivel && corrida.exigeCodigoEmbarque ? corrida.codigoEmbarque : null,
  };
}

/**
 * Cópia profunda da resposta sem os campos de segredo de embarque — usada no
 * corpo de TODA resposta da API de corridas a um DRIVER (objeto, lista ou o
 * envelope `{ success, data }`). Datas e valores primitivos passam intactos.
 */
export function semSegredosDeEmbarque<T>(valor: T): T {
  if (Array.isArray(valor)) return valor.map((v) => semSegredosDeEmbarque(v)) as unknown as T;
  if (!valor || typeof valor !== 'object' || valor instanceof Date) return valor;
  const copia: Record<string, unknown> = {};
  for (const [chave, v] of Object.entries(valor as Record<string, unknown>)) {
    if ((CAMPOS_SEGREDO_EMBARQUE as readonly string[]).includes(chave)) continue;
    copia[chave] = semSegredosDeEmbarque(v);
  }
  return copia as T;
}
