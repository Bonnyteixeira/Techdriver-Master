import { separarImagemDataUri } from './imagem-notificacao.validator';

// A validação de formato da imagem era uma regex sobre o payload inteiro, que
// no Node 20 (produção e CI) estourava a pilha com payloads de ~6M caracteres
// (RangeError -> HTTP 500). O parser linear que a substituiu precisa aceitar
// e recusar EXATAMENTE o mesmo conjunto de strings.
const REGEX_ANTIGA = /^data:image[/](png|jpe?g|webp);base64,[A-Za-z0-9+/]+=*$/;

describe('separarImagemDataUri — equivalente à regex antiga, sem backtracking', () => {
  it('concorda com a regex antiga em 20.000 entradas geradas (válidas e inválidas)', () => {
    let seed = 42;
    const rnd = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n; };
    const prefixos = ['data:image/png;base64,', 'data:image/jpg;base64,', 'data:image/jpeg;base64,', 'data:image/webp;base64,',
      'data:image/gif;base64,', 'data:image/svg+xml;base64,', 'data:text/html;base64,', 'data:image/PNG;base64,', '', 'data:image/png,'];
    const alfabeto = 'ABCXYZabcxyz0189+/=-_ .%';
    let concordam = 0;
    for (let k = 0; k < 20_000; k++) {
      let corpo = '';
      const tam = rnd(12);
      for (let i = 0; i < tam; i++) corpo += alfabeto[rnd(alfabeto.length)];
      const s = prefixos[rnd(prefixos.length)] + corpo;
      if ((separarImagemDataUri(s) !== null) === REGEX_ANTIGA.test(s)) concordam++;
      else throw new Error('divergência em: ' + JSON.stringify(s));
    }
    expect(concordam).toBe(20_000);
  });

  it('extrai formato em minúsculas e o corpo base64', () => {
    expect(separarImagemDataUri('data:image/jpeg;base64,/9j/AA==')).toEqual({ formato: 'jpeg', base64: '/9j/AA==' });
  });

  it('payload de 20M caracteres é validado sem RangeError (laço linear)', () => {
    const enorme = 'data:image/png;base64,iVBORw0KGgo' + 'A'.repeat(20_000_000);
    expect(() => separarImagemDataUri(enorme)).not.toThrow();
    expect(separarImagemDataUri(enorme)?.formato).toBe('png');
    expect(separarImagemDataUri(enorme + '<')).toBeNull();
  });
});
