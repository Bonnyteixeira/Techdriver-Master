import axios from 'axios';
import { DropdownOption } from '@shared/components/Dropdown';

// API pública da tabela FIPE (só carros nesta primeira passada — motos usariam
// /motos/marcas, fora de escopo aqui) — instância própria, sem relação com o
// `api` do backend TechDriver (baseURL/interceptors diferentes).
const fipe = axios.create({ baseURL: 'https://parallelum.com.br/fipe/api/v1', timeout: 10000 });

interface FipeBrand { codigo: string; nome: string }
interface FipeModel { codigo: number; nome: string }
interface FipeModelsResponse { modelos: FipeModel[] }
interface FipeYear { codigo: string; nome: string }

export const vehicleCatalogService = {
  async fetchBrands(): Promise<DropdownOption[]> {
    const { data } = await fipe.get<FipeBrand[]>('/carros/marcas');
    return data.map((b) => ({ id: b.codigo, label: b.nome }));
  },

  async fetchModels(brandCode: string): Promise<DropdownOption[]> {
    const { data } = await fipe.get<FipeModelsResponse>(`/carros/marcas/${brandCode}/modelos`);
    return data.modelos.map((m) => ({ id: String(m.codigo), label: m.nome }));
  },

  async fetchYears(brandCode: string, modelCode: string): Promise<DropdownOption[]> {
    const { data } = await fipe.get<FipeYear[]>(`/carros/marcas/${brandCode}/modelos/${modelCode}/anos`);
    return data.map((y) => ({ id: y.codigo, label: y.nome }));
  },
};

// Cores mais comuns no mercado brasileiro — não existe catálogo dinâmico
// (FIPE nem TechDriver) pra cor de veículo.
export const VEHICLE_COLORS: DropdownOption[] = [
  'Branco', 'Prata', 'Preto', 'Cinza', 'Vermelho', 'Azul', 'Verde', 'Amarelo', 'Marrom', 'Bege',
].map((c) => ({ id: c, label: c }));
