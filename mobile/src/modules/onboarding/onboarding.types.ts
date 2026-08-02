// Uma linha por cidade com franquia ATIVO — retorno de
// GET /public/franchise-locations, única fonte da tela de Localização.
export type FranchiseLocation = {
  pais: string;
  estado: string;
  cidade: string;
  tenantId: string;
  tenantName: string;
};
