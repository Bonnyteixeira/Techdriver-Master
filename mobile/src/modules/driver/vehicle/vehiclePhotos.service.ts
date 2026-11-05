import { File } from 'expo-file-system';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// TELA-40 — DRIVER_VEHICLE_PHOTOS. Posições (quantidade, nome e ordem) vêm da
// configuração da plataforma (GET /veiculos/fotos/posicoes) — nada fixo no
// app. O veículo é sempre o do motorista logado (rotas /veiculos/me/fotos).
// A posição principal é a foto do cadastro (foto_url), trocada só pela
// administração; o app mostra e envia as demais.

export interface PosicaoFoto {
  tipo: string;
  rotulo: string;
  principal?: boolean;
}

export interface FotoVeiculo {
  id: string;
  tipo: string;
  nome: string;
  mime: string;
  tamanho: number;
  atualizadaEm: string;
}

export interface SlotFoto {
  tipo: string;
  rotulo: string;
  foto: FotoVeiculo | null;
}

/** Uma linha por posição da galeria (sem a principal), na ordem da plataforma. */
export function montarSlots(posicoes: PosicaoFoto[], fotos: FotoVeiculo[]): SlotFoto[] {
  return posicoes
    .filter((p) => !p.principal)
    .map((p) => ({ tipo: p.tipo, rotulo: p.rotulo, foto: fotos.find((f) => f.tipo === p.tipo) ?? null }));
}

/** "2 de 4" — quantas posições da galeria já têm foto. */
export function resumoSlots(slots: SlotFoto[]): string {
  return `${slots.filter((s) => s.foto).length} de ${slots.length}`;
}

export const vehiclePhotosService = {
  async posicoes(): Promise<PosicaoFoto[]> {
    const { data } = await api.get(Endpoints.VEICULO_FOTOS_POSICOES);
    return data.data ?? [];
  },

  async listar(): Promise<FotoVeiculo[]> {
    const { data } = await api.get(Endpoints.VEICULO_ME_FOTOS);
    return data.data ?? [];
  },

  async arquivo(fotoId: string): Promise<string> {
    const { data } = await api.get(Endpoints.VEICULO_ME_FOTO(fotoId));
    return `data:${data.data.mime};base64,${data.data.arquivoBase64}`;
  },

  // O servidor confere o tipo real pelos bytes (JPG/PNG/WEBP) e regrava o mime.
  async enviar(tipo: string, uri: string): Promise<FotoVeiculo> {
    const base64 = await new File(uri).base64();
    const nome = uri.split('/').pop() ?? `${tipo.toLowerCase()}.jpg`;
    const { data } = await api.put(Endpoints.VEICULO_ME_FOTO_TIPO(tipo), { dataUrl: `data:image/jpeg;base64,${base64}`, nome });
    return data.data;
  },
};
