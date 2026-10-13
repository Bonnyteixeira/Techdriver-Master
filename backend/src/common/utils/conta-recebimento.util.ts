// Conta de recebimento do motorista (repasses/saques) — validação e
// mascaramento compartilhados por cadastro, Formas de Recebimento e saque
// automático. Os formatos seguem o que os gateways de transferência integrados
// (Asaas /v3/transfers, Efí Pix-envio) aceitam: chave Pix CPF/e-mail/telefone/
// aleatória (EVP) e conta bancária com banco (código COMPE), agência, conta,
// titular e CPF do titular.

export type TipoChavePixCanonico = 'CPF' | 'EMAIL' | 'PHONE' | 'RANDOM';

/** Aceita os dois vocabulários existentes no sistema (cadastro: TELEFONE/ALEATORIA; Formas de Recebimento: PHONE/RANDOM). */
export function canonizarTipoChavePix(tipo: string | null | undefined): TipoChavePixCanonico | null {
  switch ((tipo ?? '').toUpperCase()) {
    case 'CPF': return 'CPF';
    case 'EMAIL': return 'EMAIL';
    case 'PHONE': case 'TELEFONE': return 'PHONE';
    case 'RANDOM': case 'ALEATORIA': case 'EVP': return 'RANDOM';
    default: return null;
  }
}

const soDigitos = (v: string) => v.replace(/\D/g, '');

/** CPF com dígitos verificadores (rejeita sequências repetidas). */
export function cpfValido(valor: string | null | undefined): boolean {
  const cpf = soDigitos(valor ?? '');
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const dv = (base: string, pesoInicial: number) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (pesoInicial - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return dv(cpf.slice(0, 9), 10) === Number(cpf[9]) && dv(cpf.slice(0, 10), 11) === Number(cpf[10]);
}

export interface ChavePixNormalizada {
  tipo: TipoChavePixCanonico;
  /** Valor no formato exigido pelos gateways (CPF só dígitos, telefone +55DDDNÚMERO, e-mail minúsculo, EVP minúsculo). */
  valor: string;
}

/**
 * Valida e normaliza uma chave Pix pelo tipo. Lança Error com mensagem pronta
 * para o usuário quando inválida — nunca "corrige" um valor ambíguo.
 */
export function normalizarChavePix(tipo: string | null | undefined, valor: string | null | undefined): ChavePixNormalizada {
  const t = canonizarTipoChavePix(tipo);
  const v = (valor ?? '').trim();
  if (!t) throw new Error('Tipo de chave Pix inválido — use CPF, e-mail, telefone ou chave aleatória.');
  if (!v) throw new Error('Informe a chave Pix.');
  switch (t) {
    case 'CPF': {
      if (!cpfValido(v)) throw new Error('Chave Pix CPF inválida — confira os números.');
      return { tipo: t, valor: soDigitos(v) };
    }
    case 'EMAIL': {
      const email = v.toLowerCase();
      if (email.length > 77 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(email)) {
        throw new Error('Chave Pix e-mail inválida.');
      }
      return { tipo: t, valor: email };
    }
    case 'PHONE': {
      let d = soDigitos(v);
      if (d.length === 13 && d.startsWith('55')) d = d.slice(2);
      // DDD (11–99) + número de 8 (fixo) ou 9 dígitos (celular, começa com 9).
      if (!/^[1-9][1-9](9\d{8}|[2-8]\d{7})$/.test(d)) throw new Error('Chave Pix telefone inválida — use DDD + número.');
      return { tipo: t, valor: `+55${d}` };
    }
    case 'RANDOM': {
      const evp = v.toLowerCase();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(evp)) {
        throw new Error('Chave Pix aleatória inválida — são 32 caracteres no formato xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx.');
      }
      return { tipo: t, valor: evp };
    }
  }
}

export interface ContaBancariaEntrada {
  bankCode?: string | null;
  agency?: string | null;
  account?: string | null;
  accountDigit?: string | null;
  holderName?: string | null;
  holderCpf?: string | null;
}

/**
 * Valida os dados de uma conta bancária. `exigirCodigoBanco` = true quando a
 * conta será usada como destino de transferência (o gateway exige o código
 * COMPE do banco). Lança Error com mensagem pronta para o usuário.
 */
export function validarContaBancaria(c: ContaBancariaEntrada, exigirCodigoBanco = false): void {
  const banco = (c.bankCode ?? '').trim();
  if (exigirCodigoBanco && !banco) throw new Error('Informe o código do banco (3 dígitos, ex.: 001, 237, 341).');
  if (banco && !/^\d{3}$/.test(banco)) throw new Error('Código do banco inválido — são 3 dígitos (ex.: 001, 237, 341).');
  // Agência: até 5 números, com dígito opcional (ex.: 1234, 1234-5, 1234-X).
  if (!/^\d{1,5}(-?[\dxX])?$/.test((c.agency ?? '').trim())) throw new Error('Agência inválida — use somente números (até 5), com dígito opcional.');
  // Conta: só números (pontos/hífen/espaços tolerados como separadores), até 13 dígitos.
  const conta = (c.account ?? '').trim();
  if (!/^[\d.\-\s]+$/.test(conta) || !/^\d{1,13}$/.test(soDigitos(conta))) throw new Error('Número da conta inválido.');
  if (c.accountDigit && !/^[\dxX]{1,2}$/.test(c.accountDigit.trim())) throw new Error('Dígito da conta inválido.');
  const nome = (c.holderName ?? '').trim();
  if (nome.length < 3 || !/\s/.test(nome)) throw new Error('Informe o nome completo do titular da conta.');
  if (!cpfValido(c.holderCpf)) throw new Error('CPF do titular inválido.');
}

/* ─── Mascaramento (exibição) ─────────────────────────────────────────── */

export function mascararChavePix(tipo: string | null | undefined, valor: string | null | undefined): string {
  const v = (valor ?? '').trim();
  if (!v) return '';
  switch (canonizarTipoChavePix(tipo)) {
    case 'CPF': {
      const d = soDigitos(v);
      return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : '***';
    }
    case 'EMAIL': {
      const [usuario, dominio] = v.split('@');
      if (!dominio) return '***';
      return `${usuario.slice(0, 2)}${'*'.repeat(Math.max(1, usuario.length - 2))}@${dominio}`;
    }
    case 'PHONE': {
      const d = soDigitos(v);
      return `(**) *****-${d.slice(-4)}`;
    }
    case 'RANDOM':
      return `${v.slice(0, 4)}****-****-${v.slice(-4)}`;
    default:
      return v.length > 6 ? `${v.slice(0, 2)}***${v.slice(-2)}` : '***';
  }
}

export function mascararConta(account: string | null | undefined): string {
  const d = soDigitos(account ?? '');
  return d ? `****${d.slice(-4)}` : '';
}
