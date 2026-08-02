// Wizard de autocadastro do motorista: os validadores existentes (CreateMotoristaDto,
// auth.schema.ts no mobile) só checam "11 dígitos", sem calcular os dígitos
// verificadores reais — qualquer sequência de 11 números passava. Cálculo
// padrão do CPF (dois módulos-11 sucessivos).
export function isValidCpf(raw: string): boolean {
  const cpf = (raw || '').replace(/\D/g, '');
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false; // todos os dígitos iguais (000.000.000-00 etc.)

  const digits = cpf.split('').map(Number);

  const checkDigit = (base: number[]): number => {
    let sum = 0;
    let weight = base.length + 1;
    for (const d of base) {
      sum += d * weight;
      weight -= 1;
    }
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };

  const dv1 = checkDigit(digits.slice(0, 9));
  const dv2 = checkDigit(digits.slice(0, 10));
  return dv1 === digits[9] && dv2 === digits[10];
}

export function isAtLeast18(birthDate: string | Date): boolean {
  const dob = birthDate instanceof Date ? birthDate : new Date(birthDate);
  if (Number.isNaN(dob.getTime())) return false;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDiff = now.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age >= 18;
}
