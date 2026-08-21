// Endereço (Editar Perfil) — ViaCEP: API pública, gratuita, sem chave,
// padrão de mercado para autopreenchimento de CEP no Brasil. Não existia
// nenhuma integração de CEP no projeto (nem app nem backend) — chamada
// direto do app por ser pública/sem segredo, sem necessidade de proxy no
// backend (mesmo raciocínio de "não criar o que não precisa existir").
export interface CepResult {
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
