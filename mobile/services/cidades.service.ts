import { api } from './api';
import type { Cidade, Estado } from '../types';

export const cidadesService = {
  async listarEstados(): Promise<Estado[]> {
    const { data } = await api.get<Estado[]>('/cities/states');
    return data;
  },

  async listarPorEstado(uf: string): Promise<Cidade[]> {
    const { data } = await api.get<Cidade[]>(`/cities/state/${uf}`);
    return data;
  },

  async buscarPorId(id: string): Promise<Cidade> {
    const { data } = await api.get<Cidade>(`/cities/${id}`);
    return data;
  },

  async listarTodas(): Promise<Cidade[]> {
    const { data } = await api.get<Cidade[]>('/cities');
    return data;
  },
};

// Estados brasileiros para seleção offline (fallback sem API)
export const ESTADOS_BR: Estado[] = [
  { uf: 'AC', nome: 'Acre' },
  { uf: 'AL', nome: 'Alagoas' },
  { uf: 'AP', nome: 'Amapá' },
  { uf: 'AM', nome: 'Amazonas' },
  { uf: 'BA', nome: 'Bahia' },
  { uf: 'CE', nome: 'Ceará' },
  { uf: 'DF', nome: 'Distrito Federal' },
  { uf: 'ES', nome: 'Espírito Santo' },
  { uf: 'GO', nome: 'Goiás' },
  { uf: 'MA', nome: 'Maranhão' },
  { uf: 'MT', nome: 'Mato Grosso' },
  { uf: 'MS', nome: 'Mato Grosso do Sul' },
  { uf: 'MG', nome: 'Minas Gerais' },
  { uf: 'PA', nome: 'Pará' },
  { uf: 'PB', nome: 'Paraíba' },
  { uf: 'PR', nome: 'Paraná' },
  { uf: 'PE', nome: 'Pernambuco' },
  { uf: 'PI', nome: 'Piauí' },
  { uf: 'RJ', nome: 'Rio de Janeiro' },
  { uf: 'RN', nome: 'Rio Grande do Norte' },
  { uf: 'RS', nome: 'Rio Grande do Sul' },
  { uf: 'RO', nome: 'Rondônia' },
  { uf: 'RR', nome: 'Roraima' },
  { uf: 'SC', nome: 'Santa Catarina' },
  { uf: 'SP', nome: 'São Paulo' },
  { uf: 'SE', nome: 'Sergipe' },
  { uf: 'TO', nome: 'Tocantins' },
];
