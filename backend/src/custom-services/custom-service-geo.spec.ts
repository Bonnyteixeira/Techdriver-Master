import { isCustomServiceDisponivelNaArea, getAreasConfiguradas } from './custom-service-geo';

const servico = (areas: unknown) => ({ config: { areas } }) as any;

describe('custom-service-geo (Gate Final — Achado C3)', () => {
  it('sem áreas configuradas, disponível em qualquer tenant (mesmo texto da UI)', () => {
    expect(isCustomServiceDisponivelNaArea(servico(undefined), { cidade: 'Catanduva', estado: 'SP' })).toBe(true);
    expect(isCustomServiceDisponivelNaArea(servico([]), { cidade: 'Catanduva', estado: 'SP' })).toBe(true);
  });

  it('CIDADE listada e disponível: só aparece nessa cidade', () => {
    const s = servico([{ nivel: 'CIDADE', nome: 'Catanduva', disponivel: true }]);
    expect(isCustomServiceDisponivelNaArea(s, { cidade: 'Catanduva', estado: 'SP' })).toBe(true);
    expect(isCustomServiceDisponivelNaArea(s, { cidade: 'Campinas', estado: 'SP' })).toBe(false);
  });

  it('comparação de cidade é case-insensitive e ignora espaços', () => {
    const s = servico([{ nivel: 'CIDADE', nome: ' catanduva ', disponivel: true }]);
    expect(isCustomServiceDisponivelNaArea(s, { cidade: 'CATANDUVA', estado: 'SP' })).toBe(true);
  });

  it('CIDADE marcada indisponível bloqueia mesmo com ESTADO disponível', () => {
    const s = servico([
      { nivel: 'ESTADO', nome: 'SP', disponivel: true },
      { nivel: 'CIDADE', nome: 'Catanduva', disponivel: false },
    ]);
    expect(isCustomServiceDisponivelNaArea(s, { cidade: 'Catanduva', estado: 'SP' })).toBe(false);
    expect(isCustomServiceDisponivelNaArea(s, { cidade: 'Campinas', estado: 'SP' })).toBe(true);
  });

  it('ESTADO indisponível bloqueia toda a rede da franquia naquele estado', () => {
    const s = servico([{ nivel: 'ESTADO', nome: 'RJ', disponivel: false }]);
    expect(isCustomServiceDisponivelNaArea(s, { cidade: 'Rio de Janeiro', estado: 'RJ' })).toBe(false);
  });

  it('áreas configuradas mas nenhuma bate com o tenant: indisponível (lista de cobertura restrita)', () => {
    const s = servico([{ nivel: 'CIDADE', nome: 'Catanduva', disponivel: true }]);
    expect(isCustomServiceDisponivelNaArea(s, { cidade: 'Manaus', estado: 'AM' })).toBe(false);
  });

  it('BAIRRO não é verificável e nunca decide o resultado sozinho', () => {
    const s = servico([{ nivel: 'BAIRRO', nome: 'Centro', disponivel: true }]);
    expect(isCustomServiceDisponivelNaArea(s, { cidade: 'Catanduva', estado: 'SP' })).toBe(false); // nenhuma área verificável bateu
    expect(getAreasConfiguradas(s)).toHaveLength(1);
  });

  it('tenant sem cidade/estado cadastrados nunca casa contra uma lista configurada', () => {
    const s = servico([{ nivel: 'CIDADE', nome: 'Catanduva', disponivel: true }]);
    expect(isCustomServiceDisponivelNaArea(s, { cidade: null, estado: null })).toBe(false);
  });
});
