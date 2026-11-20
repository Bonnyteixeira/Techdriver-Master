import { dividirEndereco, imagemDaCategoria, paletaSolicitacao, GOLD_MAP_STYLE, LIGHT_MAP_STYLE } from './rideRequestPaleta';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';

describe('Tela Solicitar Corrida — visual por tema', () => {
  it('cada tema tem sua paleta e seu mapa (referências Dark/Light/Gold)', () => {
    expect(paletaSolicitacao('dark').mapStyle).toBe(DARK_MAP_STYLE);
    expect(paletaSolicitacao('light').mapStyle).toBe(LIGHT_MAP_STYLE);
    expect(paletaSolicitacao('gold').mapStyle).toBe(GOLD_MAP_STYLE);
    expect(paletaSolicitacao('gold').slogan).toBe('MOBILIDADE E CONFIANÇA');
    expect(paletaSolicitacao('dark').slogan).toBeNull();
    // Light/Gold: rótulo do card selecionado no topo; Dark: pílula embaixo.
    expect(paletaSolicitacao('light').seloNoTopo).toBe(true);
    expect(paletaSolicitacao('dark').seloNoTopo).toBe(false);
  });

  describe('dividirEndereco (balões do mapa)', () => {
    it('nome do lugar + endereço', () => {
      expect(dividirEndereco('Shopping Iguatemi, Av. Pres. Juscelino, 2041')).toEqual({
        titulo: 'Shopping Iguatemi', linha: 'Av. Pres. Juscelino, 2041',
      });
    });
    it('mantém o número junto do logradouro', () => {
      expect(dividirEndereco('Rua das Palmeiras, 123 - Centro, Catanduva - SP')).toEqual({
        titulo: 'Rua das Palmeiras, 123', linha: 'Centro, Catanduva - SP',
      });
    });
    it('vazio e sem vírgula', () => {
      expect(dividirEndereco(null)).toEqual({ titulo: '', linha: '' });
      expect(dividirEndereco('Localização atual')).toEqual({ titulo: 'Localização atual', linha: '' });
    });
  });

  it('foto da categoria vem do Painel, principal primeiro', () => {
    expect(imagemDaCategoria({ mainImageUrl: 'm.png', imageUrl: 'i.png' })).toBe('m.png');
    expect(imagemDaCategoria({ mainImageUrl: null, imageUrl: null, galleryImages: ['g.png'] })).toBe('g.png');
    expect(imagemDaCategoria({ mainImageUrl: null, imageUrl: null, galleryImages: null, iconUrl: null })).toBeNull();
  });
});
