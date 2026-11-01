// RN-040 / F0-10 / TELA-08 — termos versionados vindos do backend.
jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

import { api } from '@core/api/axios';
import { aceitesDe, isTermosDefasados, legalTermsService, textoDosTermos } from './legalTerms.service';

const t = (documentType: string, versao: string, conteudo = 'texto') => ({ documentType, versao, titulo: documentType, conteudo, obrigatorio: true });

describe('RN-040 — termos versionados no app', () => {
  beforeEach(() => jest.clearAllMocks());

  it('busca os vigentes do público no backend (não usa texto fixo)', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { data: [t('TERMOS_USO', '2.0')] } });
    const r = await legalTermsService.vigentes('PASSAGEIRO');
    expect(api.get).toHaveBeenCalledWith('/public/legal-terms', { params: { publico: 'PASSAGEIRO' } });
    expect(r[0].versao).toBe('2.0');
  });

  it('aceitesDe envia exatamente as versões exibidas', () => {
    expect(aceitesDe([t('TERMOS_USO', '2.0'), t('LGPD', '1.0')])).toEqual([
      { documentType: 'TERMOS_USO', versao: '2.0' }, { documentType: 'LGPD', versao: '1.0' },
    ]);
  });

  it('reaceite: POST /legal-terms/me/accept e devolve o que ainda falta', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { data: { pendentes: [] } } });
    const restantes = await legalTermsService.aceitar([{ documentType: 'TERMOS_USO', versao: '2.0' }]);
    expect(api.post).toHaveBeenCalledWith('/legal-terms/me/accept', { aceites: [{ documentType: 'TERMOS_USO', versao: '2.0' }] });
    expect(restantes).toEqual([]);
  });

  it('textoDosTermos não repete conteúdo idêntico e mostra a versão', () => {
    const txt = textoDosTermos([t('TERMOS_USO', '1.0', 'A'), t('LGPD', '1.0', 'A'), t('REGRAS_USO', '1.1', 'B')]);
    expect(txt.match(/\bA\b/g)).toHaveLength(1);
    expect(txt).toContain('versão 1.1');
  });

  it('reconhece o 409 TERMS_VERSION_OUTDATED', () => {
    expect(isTermosDefasados({ response: { status: 409, data: { code: 'TERMS_VERSION_OUTDATED' } } })).toBe(true);
    expect(isTermosDefasados({ response: { status: 409, data: { code: 'OUTRO' } } })).toBe(false);
  });
});
