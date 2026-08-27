import AsyncStorage from '@react-native-async-storage/async-storage';

// Cache local com prefixo por feature, sem TTL: em vez de expirar e mostrar
// tela vazia sem internet, o cache só é sobrescrito quando uma busca de rede
// tem sucesso — sempre serve o último conteúdo bom conhecido enquanto não há
// um mais novo. Extraído de modules/shared/faq/help.service.ts (única origem
// até então) pra ser reaproveitado por outras telas com cache parcial
// offline (ex.: Central da Cidade).
export function createCache(prefix: string) {
  return async function withCache<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
    try {
      const data = await fetcher();
      AsyncStorage.setItem(prefix + key, JSON.stringify(data)).catch(() => {});
      return data;
    } catch (err) {
      const cached = await AsyncStorage.getItem(prefix + key);
      if (cached) return JSON.parse(cached) as T;
      throw err;
    }
  };
}
