// P0-20 / RN-060 — PIN (e código) de embarque do lado do motorista. O backend
// só informa QUAIS confirmações o embarque exige; o motorista digita o valor
// que o passageiro mostrar. Aqui fica só a validação de formato (o servidor
// confere o valor e limita as tentativas).

export interface EntradaEmbarque {
  pin: string;
  codigo: string;
}

export function normalizarPin(texto: string): string {
  return texto.replace(/\D/g, '').slice(0, 4);
}

export function normalizarCodigo(texto: string): string {
  return texto.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

/** Mensagem de erro de formato, ou null quando dá pra enviar. */
export function validarEntradaEmbarque(
  embarque: { exigePin: boolean; exigeCodigo: boolean } | undefined,
  entrada: EntradaEmbarque,
): string | null {
  if (embarque?.exigePin && !/^\d{4}$/.test(entrada.pin)) return 'Digite o PIN de 4 dígitos que aparece no app do passageiro.';
  if (embarque?.exigeCodigo && !/^[A-Z0-9]{6}$/.test(entrada.codigo)) return 'Digite o código de 6 caracteres que aparece no app do passageiro.';
  return null;
}

/** Corpo de PATCH /corridas/:id/iniciar — só manda o que o embarque exige. */
export function corpoIniciar(
  embarque: { exigePin: boolean; exigeCodigo: boolean } | undefined,
  entrada: EntradaEmbarque,
): { pin?: string; codigoEmbarque?: string } {
  return {
    ...(embarque?.exigePin ? { pin: entrada.pin } : {}),
    ...(embarque?.exigeCodigo ? { codigoEmbarque: entrada.codigo } : {}),
  };
}
