// Nomes por extenso das 27 UFs — puramente geográfico (nunca muda), usado só
// pra exibição. NÃO é lista de operação: quais estados aparecem na tela de
// Localização vem exclusivamente de GET /public/franchise-locations —
// aqui só resolvemos a sigla que a API já devolveu ("SP") pro rótulo
// ("São Paulo").
export const BRAZILIAN_STATE_NAMES: Record<string, string> = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia',
  CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás',
  MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
  PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí',
  RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul',
  RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo',
  SE: 'Sergipe', TO: 'Tocantins',
};

export function brazilianStateName(uf: string): string {
  return BRAZILIAN_STATE_NAMES[uf.toUpperCase()] ?? uf;
}
