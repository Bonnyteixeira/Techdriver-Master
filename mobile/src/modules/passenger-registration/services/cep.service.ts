// Endereço (Etapa de Endereço do autocadastro) — ViaCEP: mesma integração
// pública/sem chave já usada em driver/account/services/cep.service.ts. Os
// dois módulos de cadastro não compartilham serviços (mesmo raciocínio já
// documentado em passengerRegistration.schema.ts para validação), então esta
// é a cópia própria do passageiro. `country` sempre "Brasil": ViaCEP só
// resolve CEP brasileiro, e o cadastro inteiro já é BR-only (CPF obrigatório).
export interface CepResult {
  country: string;
  logradouro: string;
  bairro: string;
  cidade: string;
  estado: string;
}

export const cepService = {
  async lookup(cep: string): Promise<CepResult | null> {
    const digits = cep.replace(/\D/g, '');
    if (digits.length !== 8) return null;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (data.erro) return null;
      return {
        country: 'Brasil',
        logradouro: data.logradouro ?? '',
        bairro: data.bairro ?? '',
        cidade: data.localidade ?? '',
        estado: data.uf ?? '',
      };
    } catch {
      return null;
    }
  },
};
