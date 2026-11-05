// COMP-F1-02 — atalhos Casa/Trabalho na Home: um toque e a tela de corrida
// abre com o destino preenchido (a origem continua sendo o GPS). Só aparecem
// os que o passageiro já salvou em Favoritos — nada de atalho vazio.

type Favorito = { id: string; tipo: string; label: string; address: string; lat: number; lng: number };

export interface AtalhoDestino {
  id: string;
  rotulo: 'Casa' | 'Trabalho';
  destino: { address: string; lat: number; lng: number };
}

export function atalhosDaHome(favoritos: Favorito[]): AtalhoDestino[] {
  const out: AtalhoDestino[] = [];
  for (const [tipo, rotulo] of [['CASA', 'Casa'], ['TRABALHO', 'Trabalho']] as const) {
    const f = favoritos.find((x) => x.tipo === tipo && Number.isFinite(x.lat) && Number.isFinite(x.lng));
    if (f) out.push({ id: f.id, rotulo, destino: { address: f.address, lat: f.lat, lng: f.lng } });
  }
  return out;
}
