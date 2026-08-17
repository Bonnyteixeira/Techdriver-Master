import { File } from 'expo-file-system';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// Tela "Informações do Veículo" — Central de Consulta/Documentação. Tudo
// aqui é lido do que já foi configurado pelo Painel Master e cadastrado no
// wizard de autocadastro; nenhum tipo/categoria/serviço é fixo neste app
// (ver backend/src/veiculos/veiculos.service.ts#getMeu e
// backend/src/motoristas/driver-documents.service.ts#listMinhas).

export type VeiculoStatus = 'ATIVO' | 'INATIVO' | 'EM_MANUTENCAO' | 'BLOQUEADO';
export type ServiceType = 'PASSENGER' | 'MOTOTAXI' | 'DELIVERY' | 'CORPORATE' | 'SCHEDULED';
export type VehicleType = 'CARRO' | 'MOTO' | 'SUV' | 'VAN' | 'TAXI' | 'UTILITARIO' | 'OUTRO';

export interface MeuVeiculo {
  id: string;
  placa: string;
  marca: string;
  modelo: string;
  ano: number;
  cor: string;
  fotoUrl: string | null;
  status: VeiculoStatus;
  blockReason: string | null;
  categoria: { id: string; nome: string; serviceType: ServiceType; vehicleType: VehicleType } | null;
}

export interface MeuServicoPersonalizado {
  id: string;
  nome: string;
  descricao: string | null;
  icone: string;
  cor: string | null;
}

export type MeuDocumentoStatus = 'NAO_ENVIADO' | 'PENDENTE' | 'APROVADO' | 'REPROVADO';

export interface MeuDocumento {
  tipoDocumentoId: string;
  nome: string;
  descricao: string | null;
  obrigatorio: boolean;
  permitirReenvio: boolean;
  controlarVencimento: boolean;
  documentoId: string | null;
  status: MeuDocumentoStatus;
  arquivoNome: string | null;
  enviadoEm: string | null;
  decididoEm: string | null;
  validade: string | null;
  motivoReprovacao: string | null;
}

export interface MinhaAtividade {
  id: string;
  tipo: string;
  descricao: string;
  data: string;
}

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
export function isDocumentoImagem(doc: MeuDocumento): boolean {
  return /foto/i.test(doc.nome) || (!!doc.arquivoNome && IMAGE_EXT.test(doc.arquivoNome));
}

async function fileToBase64(uri: string): Promise<string> {
  return new File(uri).base64();
}

export const vehicleInfoService = {
  async getVeiculo(): Promise<MeuVeiculo> {
    const { data } = await api.get(Endpoints.VEICULO_ME);
    return data.data as MeuVeiculo;
  },

  async getServicosPersonalizados(): Promise<MeuServicoPersonalizado[]> {
    const { data } = await api.get(Endpoints.MOTORISTA_ME_SERVICOS);
    return data.data as MeuServicoPersonalizado[];
  },

  async getDocumentos(): Promise<MeuDocumento[]> {
    const { data } = await api.get(Endpoints.DOCUMENTOS_MINHAS);
    return data.data as MeuDocumento[];
  },

  async enviarDocumento(tipoDocumentoId: string, uri: string, arquivoNome: string, validade?: string): Promise<MeuDocumento> {
    const arquivoBase64 = await fileToBase64(uri);
    const { data } = await api.post(Endpoints.DOCUMENTOS_MINHAS, { tipoDocumentoId, arquivoNome, arquivoBase64, validade });
    return data.data;
  },

  async getArquivoDocumento(documentoId: string): Promise<{ arquivoBase64: string | null; arquivoNome: string | null }> {
    const { data } = await api.get(Endpoints.DOCUMENTO_MEU_ARQUIVO(documentoId));
    return data.data;
  },

  async getAtividades(page = 1, limit = 30) {
    const { data } = await api.get(Endpoints.MOTORISTA_ME_ATIVIDADES, { params: { page, limit } });
    return data as { data: MinhaAtividade[]; meta: { total: number; page: number; limit: number; totalPages: number } };
  },
};
