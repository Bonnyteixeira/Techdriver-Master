// Endereço (Etapa de Endereço do wizard de autocadastro) — ViaCEP: mesma
// integração pública/sem chave já usada em driver/account/services/cep.service.ts
// (Editar Perfil, pós-cadastro) e em passenger-registration/services/cep.service.ts.
// Módulos de cadastro não compartilham serviços entre si (mesmo raciocínio já
// documentado em driverRegistration.schema.ts para validação), então esta é a
// cópia própria do wizard do motorista. `country` sempre "Brasil": ViaCEP só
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
