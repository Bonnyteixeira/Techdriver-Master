import { RideServiceCategoryDto } from '../types/rideRequest.types';

// RN-077 — atributos da categoria definidos pela franquia (capacidade,
// bagagem, pet). Campo não informado (null) não vira texto nenhum — nunca
// um número inventado pelo app.

type Atributos = Pick<RideServiceCategoryDto, 'maxPassengers' | 'maxLuggage' | 'allowsPets'>;

/** Linha curta do card da lista: "4 lugares · Pet". */
export function resumoAtributos(c: Atributos): string | null {
  const partes: string[] = [];
  if (c.maxPassengers) partes.push(`${c.maxPassengers} ${c.maxPassengers === 1 ? 'lugar' : 'lugares'}`);
  if (c.allowsPets) partes.push('Pet');
  return partes.length ? partes.join(' · ') : null;
}

/** Lista completa da tela de detalhe (TELA-15). */
export function atributosDetalhados(c: Atributos & Pick<RideServiceCategoryDto, 'allowsScheduling'>): { rotulo: string; valor: string }[] {
  const out: { rotulo: string; valor: string }[] = [];
  if (c.maxPassengers) out.push({ rotulo: 'Passageiros', valor: `até ${c.maxPassengers}` });
  if (c.maxLuggage != null) {
    out.push({ rotulo: 'Bagagens', valor: c.maxLuggage === 0 ? 'Sem espaço para bagagem' : `até ${c.maxLuggage}` });
  }
  out.push({ rotulo: 'Pet', valor: c.allowsPets ? 'Aceita' : 'Não aceita' });
  out.push({ rotulo: 'Agendamento', valor: c.allowsScheduling ? 'Disponível' : 'Indisponível' });
  return out;
}
