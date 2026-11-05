// F7-03 — tags da avaliação: mesma lista do catálogo do servidor.
import * as fs from 'fs';
import * as path from 'path';
import { RATING_TAGS, RATING_TAGS_MAX, alternarTag, filtrarTagsDaNota, tagsParaNota } from './ratingTags';

describe('F7-03 — tags da avaliação', () => {
  it('os códigos do app são exatamente os do catálogo do servidor', () => {
    const fonte = fs.readFileSync(path.resolve(__dirname, '../../../../../backend/src/ratings/rating-tags.ts'), 'utf8');
    for (const alvo of ['DRIVER', 'PASSENGER'] as const) {
      const bloco = fonte.split(`[RatingTarget.${alvo}]: [`)[1].split(']')[0];
      const servidor = [...bloco.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]).sort();
      expect(RATING_TAGS[alvo].map((t) => t.codigo).sort()).toEqual(servidor);
    }
    expect(fonte).toContain(`RATING_TAGS_MAX = ${RATING_TAGS_MAX}`);
  });

  it('nota alta sugere elogios, nota baixa sugere reclamações', () => {
    expect(tagsParaNota('DRIVER', 5).every((t) => t.positiva)).toBe(true);
    expect(tagsParaNota('DRIVER', 2).every((t) => !t.positiva)).toBe(true);
  });

  it('alternarTag respeita o limite e remove ao tocar de novo', () => {
    let sel: string[] = [];
    for (const t of RATING_TAGS.DRIVER) sel = alternarTag(sel, t.codigo);
    expect(sel).toHaveLength(RATING_TAGS_MAX);
    expect(alternarTag(sel, sel[0])).toHaveLength(RATING_TAGS_MAX - 1);
  });

  it('trocar a nota descarta tags da outra faixa', () => {
    expect(filtrarTagsDaNota('DRIVER', 2, ['CARRO_LIMPO', 'ATRASOU'])).toEqual(['ATRASOU']);
  });
});
