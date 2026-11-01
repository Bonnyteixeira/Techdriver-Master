// F0-04 — posições de foto do veículo aceitas pelo backend no autocadastro.
// Espelho de backend/src/veiculos/fotos-posicoes.config.ts (fonte única da
// plataforma; o backend recusa posição fora daquela lista). FRONTAL é a
// foto principal do veículo.
export const POSICOES_FOTO_VEICULO: ReadonlyArray<{ tipo: string; rotulo: string }> = [
  { tipo: 'FRONTAL', rotulo: 'Frontal' },
  { tipo: 'TRASEIRA', rotulo: 'Traseira' },
  { tipo: 'LATERAL_DIREITA', rotulo: 'Lateral direita' },
  { tipo: 'LATERAL_ESQUERDA', rotulo: 'Lateral esquerda' },
  { tipo: 'INTERNA', rotulo: 'Interna' },
];
