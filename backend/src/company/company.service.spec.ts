import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { CompanyService } from './company.service';
import { CompanyProfile } from './entities/company-profile.entity';
import { CompanySocialLink, SocialNetwork } from './entities/company-social-link.entity';
import { AppVersion, AppPlatform } from './entities/app-version.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { JuridicoDocumento, TipoJuridicoDocumento } from '../juridico-documentos/entities/juridico-documento.entity';

// Regras cobertas: BR-ABOUT-002 (institucional vem do Painel Master, com
// padrão da Matriz), BR-ABOUT-003 (data da versão casada com o binário),
// BR-ABOUT-004 (links configuráveis), BR-ABOUT-005 (termos não hardcoded),
// BR-ABOUT-006 (franquia lida do tenant, sem duplicar dado).

const repo = () => ({ find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), remove: jest.fn() });

describe('CompanyService — tela Sobre o TechDriver', () => {
  let service: CompanyService;
  let profileRepo: ReturnType<typeof repo>;
  let socialRepo: ReturnType<typeof repo>;
  let versionRepo: ReturnType<typeof repo>;
  let motoristaRepo: ReturnType<typeof repo>;
  let passageiroRepo: ReturnType<typeof repo>;
  let tenantRepo: ReturnType<typeof repo>;
  let juridicoRepo: ReturnType<typeof repo>;

  beforeEach(async () => {
    profileRepo = repo(); socialRepo = repo(); versionRepo = repo();
    motoristaRepo = repo(); passageiroRepo = repo(); tenantRepo = repo(); juridicoRepo = repo();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CompanyService,
        { provide: getRepositoryToken(CompanyProfile), useValue: profileRepo },
        { provide: getRepositoryToken(CompanySocialLink), useValue: socialRepo },
        { provide: getRepositoryToken(AppVersion), useValue: versionRepo },
        { provide: getRepositoryToken(Motorista), useValue: motoristaRepo },
        { provide: getRepositoryToken(Passageiro), useValue: passageiroRepo },
        { provide: getRepositoryToken(Tenant), useValue: tenantRepo },
        { provide: getRepositoryToken(JuridicoDocumento), useValue: juridicoRepo },
      ],
    }).compile();

    service = module.get(CompanyService);
  });

  describe('resolveProfile — padrão da Matriz vs. franquia', () => {
    it('usa o perfil da própria franquia quando ela tem um', async () => {
      profileRepo.findOne.mockResolvedValueOnce({ id: 'p-tenant', tenantId: 't1' });
      const result = await service.resolveProfile('t1');
      expect(result).toEqual({ id: 'p-tenant', tenantId: 't1' });
      // Não deve nem consultar o global se a franquia já tem o próprio.
      expect(profileRepo.findOne).toHaveBeenCalledTimes(1);
    });

    it('cai no padrão da Matriz (tenant_id NULL) quando a franquia não personalizou', async () => {
      profileRepo.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'p-global', tenantId: null });
      const result = await service.resolveProfile('t1');
      expect(result).toEqual({ id: 'p-global', tenantId: null });
      expect(profileRepo.findOne).toHaveBeenLastCalledWith({ where: { tenantId: IsNull() } });
    });
  });

  describe('resolveSocialLinks — substituição em bloco', () => {
    it('substitui a lista da Matriz inteira quando a franquia cadastrou as próprias', async () => {
      socialRepo.find.mockResolvedValueOnce([{ rede: SocialNetwork.INSTAGRAM, url: 'https://insta/franquia' }]);
      const result = await service.resolveSocialLinks('t1');
      expect(result).toHaveLength(1);
      expect(result[0].url).toBe('https://insta/franquia');
      // Não pode mesclar: o motorista veria dois Instagram diferentes.
      expect(socialRepo.find).toHaveBeenCalledTimes(1);
    });

    it('usa as da Matriz quando a franquia não cadastrou nenhuma', async () => {
      socialRepo.find
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ rede: SocialNetwork.FACEBOOK, url: 'https://fb/matriz' }]);
      const result = await service.resolveSocialLinks('t1');
      expect(result[0].url).toBe('https://fb/matriz');
    });
  });

  describe('resolvePolicies — lê juridico_documentos, não duplica tabela', () => {
    it('traduz metadata do TERMO para o formato do app', async () => {
      juridicoRepo.find.mockResolvedValue([{
        id: 'doc-1', titulo: 'Termos de Uso', arquivoBase64: null, arquivoNome: null,
        metadata: { tipoTermo: 'Política de Privacidade', versao: '2.1', data: '2026-05-10', conteudo: 'texto integral' },
      }]);
      const [policy] = await service.resolvePolicies('t1');
      expect(policy).toMatchObject({
        id: 'doc-1', tipo: 'Política de Privacidade', versao: '2.1', conteudo: 'texto integral', temArquivo: false,
      });
      expect(juridicoRepo.find).toHaveBeenCalledWith(expect.objectContaining({
        where: { tenantId: 't1', tipo: TipoJuridicoDocumento.TERMO, ativo: true },
      }));
    });

    it('cai no título do documento quando metadata.tipoTermo não foi preenchido', async () => {
      juridicoRepo.find.mockResolvedValue([{
        id: 'doc-2', titulo: 'LGPD', arquivoBase64: 'JVBER', arquivoNome: 'lgpd.pdf', metadata: null,
      }]);
      const [policy] = await service.resolvePolicies('t1');
      expect(policy.tipo).toBe('LGPD');
      expect(policy.temArquivo).toBe(true);
      expect(policy.conteudo).toBeNull();
    });
  });

  describe('getAboutForDriver', () => {
    beforeEach(() => {
      motoristaRepo.findOne.mockResolvedValue({ id: 'm1', tenantId: 't1', userId: 'u1' });
      profileRepo.findOne.mockResolvedValue({ tenantId: 't1', descricao: 'desc', missao: 'missao' });
      socialRepo.find.mockResolvedValue([]);
      juridicoRepo.find.mockResolvedValue([]);
      tenantRepo.findOne.mockResolvedValue({
        name: 'TechDriver Catanduva', city: 'Catanduva', state: 'SP',
        tenantType: 'FRANQUIA', createdAt: new Date('2026-01-15'),
      });
    });

    it('monta o bloco "Minha Operação" a partir do tenant do motorista', async () => {
      const data = await service.getAboutForDriver('u1');
      expect(data.operacao).toMatchObject({ nome: 'TechDriver Catanduva', cidade: 'Catanduva', estado: 'SP' });
    });

    it('preenche a data da versão só quando o binário informado existe no registro', async () => {
      versionRepo.findOne.mockResolvedValue({ dataLancamento: '2026-08-19', notas: 'Primeira versão' });
      const data = await service.getAboutForDriver('u1', AppPlatform.ANDROID, '1.0.0', '1');
      expect(data.versao).toEqual({ dataLancamento: '2026-08-19', notas: 'Primeira versão' });
      expect(versionRepo.findOne).toHaveBeenCalledWith({
        where: { plataforma: AppPlatform.ANDROID, versao: '1.0.0', build: '1' },
      });
    });

    it('não inventa data da versão quando o app não informa qual binário está rodando', async () => {
      const data = await service.getAboutForDriver('u1');
      expect(data.versao).toBeNull();
      expect(versionRepo.findOne).not.toHaveBeenCalled();
    });

    it('rejeita usuário que não é motorista', async () => {
      motoristaRepo.findOne.mockResolvedValue(null);
      await expect(service.getAboutForDriver('desconhecido')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getAboutForPassenger — espelha getAboutForDriver sobre o Passageiro', () => {
    beforeEach(() => {
      passageiroRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 't1', userId: 'u1' });
      profileRepo.findOne.mockResolvedValue({ tenantId: 't1', descricao: 'desc', missao: 'missao' });
      socialRepo.find.mockResolvedValue([]);
      juridicoRepo.find.mockResolvedValue([]);
      tenantRepo.findOne.mockResolvedValue({
        name: 'TechDriver Catanduva', city: 'Catanduva', state: 'SP',
        tenantType: 'FRANQUIA', createdAt: new Date('2026-01-15'),
      });
    });

    it('monta o mesmo payload "Minha Operação" a partir do tenant do passageiro', async () => {
      const data = await service.getAboutForPassenger('u1');
      expect(data.operacao).toMatchObject({ nome: 'TechDriver Catanduva', cidade: 'Catanduva', estado: 'SP' });
    });

    it('rejeita usuário que não é passageiro', async () => {
      passageiroRepo.findOne.mockResolvedValue(null);
      await expect(service.getAboutForPassenger('desconhecido')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getPolicy', () => {
    it('só devolve documento do próprio tenant do motorista', async () => {
      juridicoRepo.findOne.mockResolvedValue(null);
      await expect(service.getPolicy('doc-1', 't1')).rejects.toThrow(NotFoundException);
      expect(juridicoRepo.findOne).toHaveBeenCalledWith({
        where: { id: 'doc-1', tenantId: 't1', tipo: TipoJuridicoDocumento.TERMO },
      });
    });
  });

  // Achado real (Auditoria Enterprise Platinum): removeSocialLink() não
  // verificava posse nenhuma — TENANT_ADMIN/MANAGER de UM tenant conseguiam
  // excluir o link de rede social de QUALQUER outro tenant (ou o link global
  // da Matriz) só sabendo o UUID. Reproduzido ao vivo (200 antes → 403
  // depois). Corrigido com assertTenantAccess.
  describe('removeSocialLink — isolamento multi-tenant (IDOR)', () => {
    it('lança NotFoundException se o link não existir', async () => {
      socialRepo.findOne.mockResolvedValue(null);
      await expect(service.removeSocialLink('x', { role: 'MASTER_ADMIN' } as any)).rejects.toThrow(NotFoundException);
    });

    it('bloqueia TENANT_ADMIN de excluir o link de outro tenant', async () => {
      socialRepo.findOne.mockResolvedValue({ id: 'link-1', tenantId: 'tenant-A' });
      await expect(
        service.removeSocialLink('link-1', { role: 'TENANT_ADMIN', tenantId: 'tenant-B' } as any),
      ).rejects.toThrow('Acesso negado a recurso de outra operação (tenant)');
      expect(socialRepo.remove).not.toHaveBeenCalled();
    });

    it('bloqueia TENANT_ADMIN de excluir o link global da Matriz', async () => {
      socialRepo.findOne.mockResolvedValue({ id: 'link-1', tenantId: null });
      await expect(
        service.removeSocialLink('link-1', { role: 'TENANT_ADMIN', tenantId: 'tenant-A' } as any),
      ).rejects.toThrow('Acesso negado a recurso de outra operação (tenant)');
    });

    it('permite ao TENANT_ADMIN excluir o link do próprio tenant', async () => {
      const row = { id: 'link-1', tenantId: 'tenant-A' };
      socialRepo.findOne.mockResolvedValue(row);
      await service.removeSocialLink('link-1', { role: 'TENANT_ADMIN', tenantId: 'tenant-A' } as any);
      expect(socialRepo.remove).toHaveBeenCalledWith(row);
    });

    it('permite a MASTER_ADMIN excluir o link de qualquer tenant', async () => {
      const row = { id: 'link-1', tenantId: 'tenant-qualquer' };
      socialRepo.findOne.mockResolvedValue(row);
      await service.removeSocialLink('link-1', { role: 'MASTER_ADMIN', tenantId: undefined } as any);
      expect(socialRepo.remove).toHaveBeenCalledWith(row);
    });
  });
});
