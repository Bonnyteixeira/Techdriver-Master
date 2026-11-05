import { BadRequestException, ConflictException, HttpException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PhoneVerificationService, hashCodigo, normalizarTelefone } from './phone-verification.service';
import { PhoneVerificationPurpose } from './entities/phone-verification.entity';
import { LogSmsProvider, resolverSmsProvider } from './sms/sms-provider';

// RN-038 — OTP de telefone no cadastro; COMP-F0-02 — sem telefone provado
// não há cadastro. D4 — SmsProvider com adapter de log (real ⏸ B-03).
const SECRET = 'segredo-de-teste';
const TENANT = '11111111-1111-1111-1111-111111111111';

function montar(opts: { tenant?: any; emUso?: boolean; recentes?: any[]; verificacao?: any; sms?: any; modoSms?: boolean } = {}) {
  const jwt = new JwtService({});
  const config = { get: () => SECRET } as any;
  const updateExec = jest.fn().mockResolvedValue({ affected: 1 });
  const updateQb: any = { update: jest.fn(() => updateQb), set: jest.fn(() => updateQb), where: jest.fn(() => updateQb), execute: updateExec };
  const selQb: any = {
    where: jest.fn(() => selQb), andWhere: jest.fn(() => selQb), orderBy: jest.fn(() => selQb), addSelect: jest.fn(() => selQb),
    getMany: jest.fn().mockResolvedValue(opts.recentes ?? []), getOne: jest.fn().mockResolvedValue(opts.verificacao ?? null),
  };
  const verifRepo = {
    createQueryBuilder: jest.fn((alias?: string) => (alias ? selQb : updateQb)),
    create: jest.fn((v) => v), save: jest.fn((v) => Promise.resolve({ id: 'v-1', ...v })), update: jest.fn(), delete: jest.fn(),
  };
  const tenantRepo = { findOne: jest.fn().mockResolvedValue(opts.tenant === undefined ? { id: TENANT, slug: 'franquia' } : opts.tenant) };
  const query = jest.fn().mockResolvedValue(opts.emUso ? [{ '?column?': 1 }] : []);
  const dataSource: any = {
    manager: { query },
    getRepository: jest.fn((e: any) => (e.name === 'Tenant' ? tenantRepo : verifRepo)),
  };
  const sms = opts.sms === undefined ? { nome: 'teste', canal: 'WHATSAPP', enviar: jest.fn() } : opts.sms;
  const canais: any = {
    canal: opts.modoSms ? 'SMS' : 'WHATSAPP',
    codigoIndisponivel: opts.modoSms ? 'SMS_PROVIDER_NOT_CONFIGURED' : 'OTP_CHANNEL_NOT_CONFIGURED',
    resolver: jest.fn().mockResolvedValue(sms),
  };
  const readiness = { assertPronto: jest.fn().mockResolvedValue(undefined) };
  const svc = new PhoneVerificationService(dataSource, canais, jwt, config, readiness as any);
  const manager: any = { createQueryBuilder: jest.fn(() => updateQb), query };
  return { svc, verifRepo, sms, updateExec, manager, jwt, query, readiness, canais };
}

describe('PhoneVerificationService — RN-038', () => {
  it('normaliza telefone brasileiro para E.164 e recusa lixo', () => {
    expect(normalizarTelefone('(11) 99999-9999')).toBe('+5511999999999');
    expect(normalizarTelefone('1133334444')).toBe('+551133334444');
    expect(() => normalizarTelefone('123')).toThrow(BadRequestException);
  });

  describe('enviar', () => {
    it('gera código de 6 dígitos, guarda só o hash e manda pelo SmsProvider', async () => {
      const { svc, verifRepo, sms } = montar();
      const r = await svc.enviar({ tenantId: TENANT, phone: '(11) 99999-9999', purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO });
      expect(r.verificationId).toBe('v-1');
      const codigo = sms.enviar.mock.calls[0][2].codigo;
      expect(codigo).toMatch(/^\d{6}$/);
      expect(sms.enviar.mock.calls[0][0]).toBe('+5511999999999');
      expect(verifRepo.update).toHaveBeenCalledWith('v-1', { codeHash: hashCodigo('v-1', codigo) });
      expect(JSON.stringify(verifRepo.save.mock.calls)).not.toContain(codigo);
    });

    it('telefone já cadastrado na operação → 409 (único por tenant)', async () => {
      const { svc, sms } = montar({ emUso: true });
      await expect(svc.enviar({ tenantId: TENANT, phone: '11999999999', purpose: PhoneVerificationPurpose.CADASTRO_MOTORISTA })).rejects.toThrow(ConflictException);
      expect(sms.enviar).not.toHaveBeenCalled();
    });

    it('RN-036: tenant não pronto para motoristas → 409 antes de gastar SMS', async () => {
      const { svc, sms, readiness } = montar();
      readiness.assertPronto.mockRejectedValueOnce(new ConflictException('nao pronto'));
      await expect(svc.enviar({ tenantId: TENANT, phone: '11999999999', purpose: PhoneVerificationPurpose.CADASTRO_MOTORISTA })).rejects.toThrow(ConflictException);
      expect(readiness.assertPronto).toHaveBeenCalledWith(TENANT, 'MOTORISTA');
      expect(sms.enviar).not.toHaveBeenCalled();
    });

    it('Holding / tenant inativo → 404', async () => {
      const { svc } = montar({ tenant: { id: TENANT, slug: 'techdriver-holding' } });
      await expect(svc.enviar({ tenantId: TENANT, phone: '11999999999', purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO })).rejects.toThrow(NotFoundException);
    });

    it('OTP_CHANNEL=sms sem provedor de SMS → 503 SMS_PROVIDER_NOT_CONFIGURED (nunca finge enviar)', async () => {
      const { svc, verifRepo } = montar({ sms: null, modoSms: true });
      await expect(svc.enviar({ tenantId: TENANT, phone: '11999999999', purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO }))
        .rejects.toMatchObject({ status: 503, response: expect.objectContaining({ code: 'SMS_PROVIDER_NOT_CONFIGURED', canal: 'SMS' }) });
      expect(verifRepo.save).not.toHaveBeenCalled();
    });

    it('D4 revisada: canal padrão WhatsApp sem integração (franquia nem Matriz) → 503 OTP_CHANNEL_NOT_CONFIGURED', async () => {
      const { svc, verifRepo, canais } = montar({ sms: null });
      await expect(svc.enviar({ tenantId: TENANT, phone: '11999999999', purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO }))
        .rejects.toMatchObject({ status: 503, response: expect.objectContaining({ code: 'OTP_CHANNEL_NOT_CONFIGURED', canal: 'WHATSAPP' }) });
      expect(canais.resolver).toHaveBeenCalledWith(TENANT);
      expect(verifRepo.save).not.toHaveBeenCalled();
    });

    it('B-03: a resposta do envio diz o canal (o app mostra "WhatsApp") e a mensagem traz código e validade', async () => {
      const { svc, sms } = montar();
      const r = await svc.enviar({ tenantId: TENANT, phone: '11999999999', purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO });
      expect(r.canal).toBe('WHATSAPP');
      const [, mensagem, meta] = sms.enviar.mock.calls[0];
      expect(mensagem).toContain(meta.codigo);
      expect(mensagem).toMatch(/10 minutos/);
      expect(meta.validadeMin).toBe(10);
    });

    it('B-03: falha do provedor → 503 OTP_SEND_FAILED e o código não fica válido (linha descartada)', async () => {
      const { svc, sms, verifRepo } = montar();
      sms.enviar.mockRejectedValueOnce(new Error('HTTP 500'));
      await expect(svc.enviar({ tenantId: TENANT, phone: '11999999999', purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO }))
        .rejects.toMatchObject({ status: 503, response: expect.objectContaining({ code: 'OTP_SEND_FAILED', canal: 'WHATSAPP' }) });
      expect(verifRepo.delete).toHaveBeenCalledWith('v-1');
    });

    it('reenvio antes de 60 s → 429', async () => {
      const { svc } = montar({ recentes: [{ createdAt: new Date() }] });
      await expect(svc.enviar({ tenantId: TENANT, phone: '11999999999', purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO })).rejects.toThrow(HttpException);
    });

    it('mais de 3 envios na janela → 429', async () => {
      const velho = new Date(Date.now() - 5 * 60_000);
      const { svc } = montar({ recentes: [{ createdAt: velho }, { createdAt: velho }, { createdAt: velho }] });
      await expect(svc.enviar({ tenantId: TENANT, phone: '11999999999', purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO })).rejects.toMatchObject({ status: 429 });
    });
  });

  describe('verificar', () => {
    const base = { id: 'v-1', tenantId: TENANT, phone: '+5511999999999', purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO, attempts: 0, maxAttempts: 5, expiresAt: new Date(Date.now() + 60_000), consumedAt: null };

    it('código certo → token de telefone verificado', async () => {
      const { svc, jwt } = montar({ verificacao: { ...base, codeHash: hashCodigo('v-1', '123456') } });
      const r = await svc.verificar('v-1', '123456');
      const claims: any = jwt.verify(r.phoneVerificationToken, { secret: SECRET });
      expect(claims).toEqual(expect.objectContaining({ type: 'phone-verified', vid: 'v-1', phone: '+5511999999999', tenantId: TENANT }));
    });

    it('código errado → 400 e a tentativa é contada', async () => {
      const { svc, updateExec } = montar({ verificacao: { ...base, codeHash: hashCodigo('v-1', '123456') } });
      await expect(svc.verificar('v-1', '000000')).rejects.toThrow(BadRequestException);
      expect(updateExec).toHaveBeenCalled();
    });

    it('expirado → OTP_EXPIRED', async () => {
      const { svc } = montar({ verificacao: { ...base, expiresAt: new Date(Date.now() - 1000), codeHash: 'x' } });
      await expect(svc.verificar('v-1', '123456')).rejects.toMatchObject({ response: expect.objectContaining({ code: 'OTP_EXPIRED' }) });
    });

    it('tentativas esgotadas → OTP_TOO_MANY_ATTEMPTS', async () => {
      const { svc } = montar({ verificacao: { ...base, attempts: 5, codeHash: 'x' } });
      await expect(svc.verificar('v-1', '123456')).rejects.toMatchObject({ response: expect.objectContaining({ code: 'OTP_TOO_MANY_ATTEMPTS' }) });
    });
  });

  describe('consumir (dentro da transação do cadastro)', () => {
    async function token(jwt: JwtService, over: any = {}) {
      return jwt.signAsync({ type: 'phone-verified', vid: 'v-1', phone: '+5511999999999', tenantId: TENANT, purpose: 'CADASTRO_PASSAGEIRO', ...over }, { secret: SECRET, expiresIn: '30m' });
    }
    const esperado = { tenantId: TENANT, phone: '(11) 99999-9999', purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO };

    it('token válido do mesmo telefone/tenant consome a verificação', async () => {
      const { svc, manager, updateExec, jwt } = montar();
      await expect(svc.consumir(manager, await token(jwt), esperado)).resolves.toBe('+5511999999999');
      expect(updateExec).toHaveBeenCalled();
    });

    it('sem token → PHONE_NOT_VERIFIED', async () => {
      const { svc, manager } = montar();
      await expect(svc.consumir(manager, undefined, esperado)).rejects.toMatchObject({ response: expect.objectContaining({ code: 'PHONE_NOT_VERIFIED' }) });
    });

    it('token de outro telefone ou outro tenant é recusado', async () => {
      const { svc, manager, jwt } = montar();
      await expect(svc.consumir(manager, await token(jwt, { phone: '+5511888888888' }), esperado)).rejects.toThrow(BadRequestException);
      await expect(svc.consumir(manager, await token(jwt, { tenantId: 'outro' }), esperado)).rejects.toThrow(BadRequestException);
    });

    it('token adulterado/expirado → 401', async () => {
      const { svc, manager } = montar();
      await expect(svc.consumir(manager, 'abc.def.ghi', esperado)).rejects.toThrow(UnauthorizedException);
    });

    it('uso único: verificação já consumida (UPDATE sem linha) → recusado', async () => {
      const { svc, manager, updateExec, jwt } = montar();
      updateExec.mockResolvedValueOnce({ affected: 0 });
      await expect(svc.consumir(manager, await token(jwt), esperado)).rejects.toMatchObject({ response: expect.objectContaining({ code: 'PHONE_NOT_VERIFIED' }) });
    });
  });
});

describe('SmsProvider — D4', () => {
  it('fora de produção sem configuração usa o adapter de log', () => {
    expect(resolverSmsProvider({ NODE_ENV: 'development' })?.nome).toBe('log');
  });
  it('em produção sem SMS_PROVIDER não há provedor (envio responde 503)', () => {
    expect(resolverSmsProvider({ NODE_ENV: 'production' })).toBeNull();
  });
  it('provedor real desconhecido (ainda não implementado, B-03) → null', () => {
    expect(resolverSmsProvider({ NODE_ENV: 'production', SMS_PROVIDER: 'twilio' })).toBeNull();
  });
  it('adapter de log em produção nunca escreve o código no log', async () => {
    const p = new LogSmsProvider(true);
    const spy = jest.spyOn((p as any).logger, 'warn').mockImplementation(() => undefined);
    await p.enviar('+5511999999999', 'msg', { codigo: '424242' });
    expect(JSON.stringify(spy.mock.calls)).not.toContain('424242');
  });
});
