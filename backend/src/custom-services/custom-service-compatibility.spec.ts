import { getCategoriasPermitidas, isCustomServiceCompativelComCategoria } from './custom-service-compatibility';

// CAT-01 — a compatibilidade serviço × categoria de corrida vem SÓ de
// config.compatibilidade.categoriasPermitidas (ids de ServiceCategory),
// nunca de custom_services.categoria_id (agrupamento visual).

const svc = (categoriasPermitidas?: unknown, categoriaId: string | null = 'grupo-conforto') =>
  ({ categoriaId, config: categoriasPermitidas === undefined ? {} : { compatibilidade: { categoriasPermitidas } } }) as any;

describe('custom-service-compatibility', () => {
  describe('getCategoriasPermitidas', () => {
    it('lista vazia quando não há config', () => {
      expect(getCategoriasPermitidas(svc())).toEqual([]);
    });
    it('ignora valores não-string e vazios', () => {
      expect(getCategoriasPermitidas(svc(['cat-a', '', 123, null, 'cat-b']))).toEqual(['cat-a', 'cat-b']);
    });
    it('lista vazia quando categoriasPermitidas não é array', () => {
      expect(getCategoriasPermitidas(svc('cat-a'))).toEqual([]);
    });
  });

  describe('isCustomServiceCompativelComCategoria', () => {
    it('sem restrição → compatível com qualquer categoria (inclusive nenhuma)', () => {
      expect(isCustomServiceCompativelComCategoria(svc([]), 'cat-exec')).toBe(true);
      expect(isCustomServiceCompativelComCategoria(svc([]), null)).toBe(true);
      expect(isCustomServiceCompativelComCategoria(svc(), 'cat-exec')).toBe(true);
    });

    it('com restrição → só as categorias listadas', () => {
      const s = svc(['cat-exec', 'cat-black']);
      expect(isCustomServiceCompativelComCategoria(s, 'cat-exec')).toBe(true);
      expect(isCustomServiceCompativelComCategoria(s, 'cat-moto')).toBe(false);
    });

    it('com restrição mas corrida SEM categoria → incompatível', () => {
      expect(isCustomServiceCompativelComCategoria(svc(['cat-exec']), null)).toBe(false);
    });

    it('o agrupamento visual (categoriaId) NUNCA influencia a decisão', () => {
      // mesmo serviço, agrupamento "grupo-conforto", sem categoriasPermitidas
      // → continua disponível pra qualquer categoria de corrida.
      const s = svc(undefined, 'grupo-conforto');
      expect(isCustomServiceCompativelComCategoria(s, 'cat-qualquer')).toBe(true);
    });
  });
});
