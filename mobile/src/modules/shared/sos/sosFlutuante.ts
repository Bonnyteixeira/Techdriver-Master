// COMP-F5-01 — botão SOS flutuante (PRD §16): visível sobre o mapa durante
// toda a corrida com motorista (do aceite ao fim da viagem), nos dois apps.
// Antes o passageiro só tinha uma linha "SOS" dentro da folha inferior.
const STATUS_COM_SOS = new Set(['MOTORISTA_ACEITO', 'MOTORISTA_A_CAMINHO', 'MOTORISTA_CHEGOU', 'EM_ANDAMENTO']);

export function mostrarSosFlutuante(status: string | null | undefined): boolean {
  return !!status && STATUS_COM_SOS.has(status);
}
