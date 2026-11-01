import { BadRequestException, ConflictException } from '@nestjs/common';
import { LegalTermsService, publicoDoPapel } from './legal-terms.service';
import { PublicoTermo } from './entities/legal-term.entity';
import { Role } from '../roles/roles.enum';

// RN-040 — termos versionados servidos pelo backend; novo aceite a cada versão.
const linha = (documentType: string, versao: string, obrigatorio = true) => ({
  documentType, versao, titulo: documentType, conteudo: 'texto', obrigatorio, publicadoEm: new Date('2026-01-01'),
});

function montar(vigentes: any[], aceitos: Array<{ document_type: string; term_version: string }> = []) {
  const qb: any = {};
  for (const m of ['distinctOn', 'where', 'andWhere', 'orderBy', 'addOrderBy']) qb[m] = jest.fn(() => qb);
  qb.getMany = jest.fn().mockResolvedValue(vigentes);
  const legalRepo = { createQueryBuilder: jest.fn(() => qb), findOne: jest.fn(), save: jest.fn((v) => Promise.resolve({ id: 'novo', ...v })), create: jest.fn((v) => v), find: jest.fn() };
  const consentRepo = { create: jest.fn((v) => v), save: jest.fn((v) => Promise.resolve(v)) };
  const manager = { getRepository: jest.fn((e: any) => (e.name === 'ConsentRecord' ? consentRepo : legalRepo)) };
  const dataSource: any = {
    manager,
    getRepository: jest.fn(() => legalRepo),
    query: jest.fn().mockResolvedValue(aceitos),
    transaction: jest.fn((cb: any) => cb(manager)),
  };
  const audit = { log: jest.fn() };
  return { svc: new LegalTermsService(dataSource, audit as any), legalRepo, consentRepo, dataSource, audit };
}

describe('LegalTermsService — RN-040', () => {
  it('publicoDoPapel: só DRIVER e PASSENGER têm termos de app', () => {
    expect(publicoDoPapel(Role.PASSENGER)).toBe(PublicoTermo.PASSAGEIRO);
    expect(publicoDoPapel(Role.DRIVER)).toBe(PublicoTermo.MOTORISTA);
    expect(publicoDoPapel(Role.TENANT_ADMIN)).toBeNull();
  });

  describe('validarAceites (cadastro)', () => {
    it('aceita quando todas as versões enviadas são as vigentes', async () => {
      const { svc } = montar([linha('TERMOS_USO', '2.0'), linha('LGPD', '1.0')]);
      const r = await svc.validarAceites(PublicoTermo.PASSAGEIRO, [{ documentType: 'TERMOS_USO', versao: '2.0' }, { documentType: 'LGPD', versao: '1.0' }]);
      expect(r.map((t) => t.documentType)).toEqual(['TERMOS_USO', 'LGPD']);
    });

    it('versão defasada → 409 TERMS_VERSION_OUTDATED', async () => {
      const { svc } = montar([linha('TERMOS_USO', '2.0')]);
      await expect(svc.validarAceites(PublicoTermo.PASSAGEIRO, [{ documentType: 'TERMOS_USO', versao: '1.0' }]))
        .rejects.toMatchObject({ response: expect.objectContaining({ code: 'TERMS_VERSION_OUTDATED' }) });
    });

    it('documento obrigatório ausente → 400', async () => {
      const { svc } = montar([linha('TERMOS_USO', '1.0'), linha('LGPD', '1.0')]);
      await expect(svc.validarAceites(PublicoTermo.PASSAGEIRO, [{ documentType: 'LGPD', versao: '1.0' }])).rejects.toThrow(BadRequestException);
    });

    it('documento opcional pode ficar de fora', async () => {
      const { svc } = montar([linha('LGPD', '1.0'), linha('EXTRA', '1.0', false)]);
      await expect(svc.validarAceites(PublicoTermo.MOTORISTA, [{ documentType: 'LGPD', versao: '1.0' }])).resolves.toHaveLength(1);
    });
  });

  describe('pendentes (reaceite — TELA-08)', () => {
    it('versão nova publicada vira pendente para quem aceitou a anterior', async () => {
      const { svc } = montar([linha('TERMOS_USO', '2.0'), linha('LGPD', '1.0')], [
        { document_type: 'TERMOS_USO', term_version: '1.0' }, { document_type: 'LGPD', term_version: '1.0' },
      ]);
      const p = await svc.pendentes('u1', PublicoTermo.PASSAGEIRO);
      expect(p.map((t) => `${t.documentType}@${t.versao}`)).toEqual(['TERMOS_USO@2.0']);
    });

    it('usuário em dia não tem pendência', async () => {
      const { svc } = montar([linha('LGPD', '1.0')], [{ document_type: 'LGPD', term_version: '1.0' }]);
      await expect(svc.pendentes('u1', PublicoTermo.MOTORISTA)).resolves.toEqual([]);
    });
  });

  describe('aceitar', () => {
    it('grava o aceite com o sub/tenant do JWT', async () => {
      const { svc, consentRepo } = montar([linha('TERMOS_USO', '2.0')]);
      await svc.aceitar({ sub: 'u1', role: Role.PASSENGER, tenantId: 't1' }, [{ documentType: 'TERMOS_USO', versao: '2.0' }], '1.1.1.1');
      expect(consentRepo.save).toHaveBeenCalledWith([expect.objectContaining({ userId: 'u1', tenantId: 't1', documentType: 'TERMOS_USO', termVersion: '2.0', ip: '1.1.1.1' })]);
    });

    it('aceitar versão que não é a vigente → 409 e nada gravado', async () => {
      const { svc, consentRepo } = montar([linha('TERMOS_USO', '2.0')]);
      await expect(svc.aceitar({ sub: 'u1', role: Role.PASSENGER }, [{ documentType: 'TERMOS_USO', versao: '1.0' }])).rejects.toThrow(ConflictException);
      expect(consentRepo.save).not.toHaveBeenCalled();
    });

    it('documento de outro público → 400', async () => {
      const { svc } = montar([linha('LGPD', '1.0')]);
      await expect(svc.aceitar({ sub: 'u1', role: Role.DRIVER }, [{ documentType: 'REGRAS_USO', versao: '1.0' }])).rejects.toThrow(BadRequestException);
    });
  });

  describe('publicar (Matriz)', () => {
    it('versão já publicada é imutável → 409', async () => {
      const { svc, legalRepo } = montar([]);
      legalRepo.findOne.mockResolvedValue({ id: 'x' });
      await expect(svc.publicar({ publico: PublicoTermo.PASSAGEIRO, documentType: 'TERMOS_USO', versao: '1.0', titulo: 't', conteudo: 'c' }, 'm1'))
        .rejects.toThrow(ConflictException);
    });

    it('publica nova versão com autor e trilha de auditoria', async () => {
      const { svc, legalRepo, audit } = montar([]);
      legalRepo.findOne.mockResolvedValue(null);
      await svc.publicar({ publico: PublicoTermo.MOTORISTA, documentType: 'LGPD', versao: '1.1', titulo: 't', conteudo: 'c' }, 'm1');
      expect(legalRepo.save).toHaveBeenCalledWith(expect.objectContaining({ versao: '1.1', publicadoPor: 'm1', obrigatorio: true }));
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'LEGAL_TERM_PUBLISHED' }));
    });
  });
});
