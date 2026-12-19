import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { User, UserStatus } from '../users/entities/user.entity';
import { Role } from '../roles/roles.enum';
import { Passageiro, PassageiroStatus } from '../passageiros/entities/passageiro.entity';
import { PassengerEmergencyContact } from '../security/entities/passenger-emergency-contact.entity';
import { PassengerPixKey } from '../security/entities/passenger-pix-key.entity';
import { HOLDING_SLUG, Tenant, TenantStatus } from '../tenants/entities/tenant.entity';
import { hashPassword } from '../common/utils/password.util';
import { isValidCpf, isAtLeast18 } from '../common/utils/cpf.util';
import { AuthService } from '../auth/auth.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ReferralsService } from '../referrals/referrals.service';
import { UsersService } from '../users/users.service';
import { CompletarCadastroPassageiroDto, RegisterPassengerDto } from './dto/register-passenger.dto';
import { pendenciasCadastroPassageiro } from '../passageiros/passageiro-cadastro.util';
import { LegalTermsService } from '../legal-terms/legal-terms.service';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';
import { PhoneVerificationService } from '../phone-verification/phone-verification.service';
import { PhoneVerificationPurpose } from '../phone-verification/entities/phone-verification.entity';
import { PublicoTermo } from '../legal-terms/entities/legal-term.entity';
import { StorageService } from '../storage/storage.service';
import { StoredFile } from '../storage/storage-provider.interface';
import { nomeArquivoSeguro, validarImagemDataUrl } from '../common/utils/imagem-segura.util';

// Marketing é opt-in avulso (não é documento legal versionado).
const MARKETING_OPT_IN_VERSION = 'opt-in';
// Mesmo teto do autocadastro do motorista (driver-registration.service.ts).
const SELFIE_MAX_BYTES = 3 * 1024 * 1024;

export interface PassengerRegistrationResult {
  access_token: string;
  refresh_token: string;
  user: User;
  passageiro: Passageiro;
}

@Injectable()
export class PassengerRegistrationService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authService: AuthService,
    private readonly auditLogsService: AuditLogsService,
    private readonly referralsService: ReferralsService,
    private readonly usersService: UsersService,
    private readonly legalTermsService: LegalTermsService,
    private readonly phoneVerificationService: PhoneVerificationService,
    private readonly tenantReadiness: TenantReadinessService,
    private readonly storage: StorageService,
  ) {}

  // Achado no teste ponta a ponta (2026-11-18): a selfie era gravada como
  // base64 montado à mão direto em profile_photo_url — sem validar o tipo
  // real da imagem e sem passar pelo StorageService, então viajava inteira em
  // toda oferta ao motorista mesmo com STORAGE_PROVIDER=s3. Agora segue o
  // mesmo caminho do motorista (F0-04).
  private async subirSelfie(base64OuDataUrl: string, tenantId: string): Promise<StoredFile> {
    const dataUrl = /^data:/.test(base64OuDataUrl) ? base64OuDataUrl : `data:image/jpeg;base64,${base64OuDataUrl}`;
    const img = await validarImagemDataUrl(dataUrl, SELFIE_MAX_BYTES);
    return this.storage.upload({
      dataUrl: img.dataUrl, fileName: nomeArquivoSeguro(undefined, `selfie.${img.mime.split('/')[1]}`),
      mimeType: img.mime, folder: `passageiros/${tenantId}`,
    });
  }

  // "Completar cadastro" — passageiro criado pelo PAINEL (PassageirosService.create
  // gera conta PASSENGER com senha temporária). Depois de trocar a senha, o app
  // pergunta aqui o que falta e abre o wizard pré-preenchido.
  async getCompletarCadastro(userId: string) {
    const passageiro = await this.dataSource.getRepository(Passageiro).findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');
    const conta = await this.dataSource.getRepository(User).findOne({ where: { id: userId } });
    const faltando = pendenciasCadastroPassageiro(passageiro, !!conta?.phoneVerifiedAt);
    const contatos = await this.dataSource.getRepository(PassengerEmergencyContact).count({ where: { passageiroId: passageiro.id } });
    const [nome, ...sobrenome] = String(passageiro.name ?? '').trim().split(/\s+/);
    return {
      incompleto: faltando.length > 0,
      faltando,
      tenantId: passageiro.tenantId,
      telefoneVerificado: !!conta?.phoneVerifiedAt,
      temFoto: !!passageiro.profilePhotoUrl,
      temContatoEmergencia: contatos > 0,
      dados: {
        name: nome ?? '', lastName: sobrenome.join(' '), email: passageiro.email, phone: passageiro.phone ?? conta?.phone ?? null,
        cpf: passageiro.cpf ? String(passageiro.cpf).replace(/\D/g, '') : null,
        birthDate: passageiro.birthDate ? new Date(passageiro.birthDate).toISOString().slice(0, 10) : null,
        zipCode: passageiro.zipCode ?? null, country: passageiro.country ?? null, address: passageiro.address ?? null,
        addressNumber: passageiro.addressNumber ?? null, addressComplement: passageiro.addressComplement ?? null,
        neighborhood: passageiro.neighborhood ?? null, city: passageiro.city ?? null, state: passageiro.state ?? null,
      },
    };
  }

  async completarCadastroPainel(userId: string, dto: CompletarCadastroPassageiroDto, ip?: string): Promise<{ passageiro: Passageiro }> {
    if (!isValidCpf(dto.cpf)) throw new BadRequestException('CPF inválido');
    if (!isAtLeast18(dto.birthDate)) throw new BadRequestException('É necessário ser maior de idade para usar o app como passageiro');
    const conta = await this.dataSource.getRepository(User).findOne({ where: { id: userId } });
    if (!conta || !conta.tenantId) throw new NotFoundException('Conta não encontrada');
    const atual = await this.dataSource.getRepository(Passageiro).findOne({ where: { userId } });
    if (!atual) throw new NotFoundException('Passageiro não encontrado para este usuário');
    if (pendenciasCadastroPassageiro(atual, !!conta.phoneVerifiedAt).length === 0) throw new ConflictException('Seu cadastro já está completo');

    const selfie = dto.selfieBase64 ? await this.subirSelfie(dto.selfieBase64, atual.tenantId) : null;
    const cpf = dto.cpf.replace(/\D/g, '');
    const fullName = `${dto.name} ${dto.lastName}`.trim();
    const passageiro = await this.dataSource.transaction(async (manager) => {
      const passageiroRepo = manager.getRepository(Passageiro);
      const dono = await passageiroRepo.findOne({ where: { cpf } });
      if (dono && dono.id !== atual.id) throw new ConflictException('CPF já cadastrado');

      // RN-038 — telefone provado por OTP; o já verificado na conta (mesmo número) dispensa.
      const mesmoTelefoneVerificado = !!conta.phoneVerifiedAt
        && String(conta.phone ?? '').replace(/\D/g, '') === String(dto.phone ?? '').replace(/\D/g, '');
      if (!mesmoTelefoneVerificado) {
        await this.phoneVerificationService.consumir(manager, dto.phoneVerificationToken, {
          tenantId: atual.tenantId, phone: dto.phone, purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO,
        });
      }
      await manager.getRepository(User).update(conta.id, {
        name: fullName, phone: dto.phone, ...(mesmoTelefoneVerificado ? {} : { phoneVerifiedAt: new Date() }),
      });

      const salvo = await passageiroRepo.save(passageiroRepo.merge(atual, {
        name: fullName, phone: dto.phone, cpf, birthDate: new Date(`${dto.birthDate.slice(0, 10)}T12:00:00Z`),
        zipCode: dto.zipCode, country: dto.country ?? atual.country, address: dto.address, addressNumber: dto.addressNumber,
        addressComplement: dto.addressComplement ?? atual.addressComplement, neighborhood: dto.neighborhood,
        city: dto.city, state: dto.state,
        profilePhotoUrl: selfie?.url ?? atual.profilePhotoUrl,
      } as Partial<Passageiro>));

      if (dto.emergencyContact) {
        const contatoRepo = manager.getRepository(PassengerEmergencyContact);
        await contatoRepo.save(contatoRepo.create({
          passageiroId: salvo.id, nome: dto.emergencyContact.nome,
          parentesco: dto.emergencyContact.parentesco, telefone: dto.emergencyContact.telefone,
        }));
      }
      return salvo;
    }).catch(async (err) => {
      if (selfie) await this.storage.delete(selfie.provider, selfie.key).catch(() => undefined);
      throw err;
    });

    void this.auditLogsService.log({
      tenantId: passageiro.tenantId, userId, action: 'CADASTRO_COMPLETADO_APP', resource: 'passageiro', resourceId: passageiro.id, ip,
      metadata: { descricao: `Passageiro ${passageiro.name} completou pelo app o cadastro iniciado no painel` },
    });
    return { passageiro };
  }

  async register(dto: RegisterPassengerDto, ip?: string): Promise<PassengerRegistrationResult> {
    if (!isValidCpf(dto.cpf)) throw new BadRequestException('CPF inválido');
    if (!isAtLeast18(dto.birthDate)) throw new BadRequestException('É necessário ser maior de idade para se cadastrar como passageiro');

    // BR-PASS-009 — termos obrigatórios precisam ser aceitos individualmente
    // (não um único checkbox genérico); marketing (BR-PASS-010) fica de fora
    // desta checagem de propósito.
    const { termosUso, politicaPrivacidade, lgpd, regrasUso } = dto.consents;
    const faltando: string[] = [];
    if (!termosUso) faltando.push('Termos de Uso');
    if (!politicaPrivacidade) faltando.push('Política de Privacidade');
    if (!lgpd) faltando.push('LGPD');
    if (!regrasUso) faltando.push('Regras de Utilização do Serviço');
    if (faltando.length > 0) {
      throw new BadRequestException(`É necessário aceitar: ${faltando.join(', ')}`);
    }

    const fullName = `${dto.name} ${dto.lastName}`.trim();

    // RN-036 — só cadastra em operação pronta para atender passageiros.
    await this.tenantReadiness.assertPronto(dto.tenantId, 'PASSAGEIRO');

    // RN-040 — os documentos aceitos (booleans acima) precisam estar na
    // versão VIGENTE servida pelo backend.
    const mapaBool: Record<string, boolean> = {
      TERMOS_USO: !!termosUso, POLITICA_PRIVACIDADE: !!politicaPrivacidade, LGPD: !!lgpd, REGRAS_USO: !!regrasUso,
    };
    const termosAceitos = (dto.termos ?? []).filter((t) => mapaBool[t.documentType] !== false);

    const selfie = dto.selfieBase64 ? await this.subirSelfie(dto.selfieBase64, dto.tenantId) : null;

    const { user, passageiro } = await this.dataSource.transaction(async (manager: EntityManager) => {
      const termosVigentes = await this.legalTermsService.validarAceites(PublicoTermo.PASSAGEIRO, termosAceitos, manager);
      const userRepo = manager.getRepository(User);
      const passageiroRepo = manager.getRepository(Passageiro);
      const emergencyContactRepo = manager.getRepository(PassengerEmergencyContact);
      const pixKeyRepo = manager.getRepository(PassengerPixKey);
      const tenantRepo = manager.getRepository(Tenant);

      if (await userRepo.findOne({ where: { email: dto.email } })) {
        throw new ConflictException('E-mail já cadastrado');
      }
      if (await passageiroRepo.findOne({ where: { email: dto.email } })) {
        throw new ConflictException('E-mail já cadastrado');
      }
      if (await passageiroRepo.findOne({ where: { cpf: dto.cpf.replace(/\D/g, '') } })) {
        throw new ConflictException('CPF já cadastrado');
      }

      // Mesmo raciocínio de DriverRegistrationService.register() — a cidade/
      // estado do passageiro não é digitada no wizard, vem do tenant
      // (franquia) já resolvido na tela de Localização compartilhada
      // (ver public-locations.service.ts, useAppStore().tenantId no app).
      // Achado de auditoria (paridade com M-15 em DriverRegistrationService):
      // faltava o mesmo filtro `status: ATIVO` aqui — um tenantId de payload
      // manipulado apontava pra uma operação PENDENTE (ainda não homologada),
      // SUSPENSA, BLOQUEADA ou ENCERRADA e o autocadastro completava assim
      // mesmo, criando passageiros numa franquia que nunca deveria aceitar
      // novos usuários (nunca passou pela tela pública de Localização, que só
      // lista tenant ATIVO — ver GET /public/franchise-locations).
      const tenant = await tenantRepo.findOne({ where: { id: dto.tenantId, status: TenantStatus.ATIVO } });
      // F0-06 — a Holding (Matriz) não é operação de cadastro.
      if (!tenant || tenant.slug === HOLDING_SLUG) throw new NotFoundException('Operação inválida ou indisponível para autocadastro');

      // RN-038 / COMP-F0-02 — o passageiro nascia ATIVO sem verificação
      // nenhuma. Agora o telefone precisa ter sido provado por OTP (token de
      // uso único consumido nesta transação) e é único na operação.
      await this.phoneVerificationService.consumir(manager, dto.phoneVerificationToken, {
        tenantId: dto.tenantId, phone: dto.phone, purpose: PhoneVerificationPurpose.CADASTRO_PASSAGEIRO,
      });

      const passwordHash = await hashPassword(dto.password);
      const savedUser = await userRepo.save(
        userRepo.create({
          tenantId: dto.tenantId,
          name: fullName,
          email: dto.email,
          phone: dto.phone,
          passwordHash,
          role: Role.PASSENGER,
          perfisApp: [Role.PASSENGER],
          status: UserStatus.ATIVO,
          phoneVerifiedAt: new Date(),
          biometricEnabled: dto.biometricOptIn,
        }),
      );

      // Mesma geração de PassageirosService.create() (linha ~64) — sem isto o
      // passageiro autocadastrado ficava sem referralCode pra sempre, gap
      // real encontrado ao auditar este service.
      const referralCode = Math.random().toString(36).substring(2, 8).toUpperCase();

      // BR-PASS-011 (indicação) — só grava `referredBy` se o código informado
      // corresponder a outro passageiro do mesmo tenant. Sem entidade de
      // tracking/bônus própria (diferente do motorista com DriverReferral) —
      // Passageiro.referredBy é só um campo informativo simples.
      let referredBy: string | undefined;
      if (dto.referralCode) {
        const indicador = await passageiroRepo.findOne({
          where: { referralCode: dto.referralCode.trim().toUpperCase(), tenantId: dto.tenantId },
        });
        if (indicador) referredBy = indicador.referralCode;
      }

      const savedPassageiro = await passageiroRepo.save(
        passageiroRepo.create({
          tenantId: dto.tenantId,
          userId: savedUser.id,
          name: fullName,
          email: dto.email,
          phone: dto.phone,
          cpf: dto.cpf.replace(/\D/g, ''),
          birthDate: new Date(`${dto.birthDate.slice(0, 10)}T12:00:00Z`),
          zipCode: dto.zipCode,
          country: dto.country,
          address: dto.address,
          addressNumber: dto.addressNumber,
          addressComplement: dto.addressComplement,
          neighborhood: dto.neighborhood,
          city: dto.city ?? tenant.city,
          state: dto.state ?? tenant.state,
          status: PassageiroStatus.ATIVO,
          profilePhotoUrl: selfie?.url ?? undefined,
          referralCode,
          referredBy,
          aceitaDinheiro: dto.paymentPreferences.aceitaDinheiro,
        }),
      );

      if (dto.emergencyContact) {
        await emergencyContactRepo.save(
          emergencyContactRepo.create({
            passageiroId: savedPassageiro.id,
            nome: dto.emergencyContact.nome,
            parentesco: dto.emergencyContact.parentesco,
            telefone: dto.emergencyContact.telefone,
          }),
        );
      }

      // Cartão tokenizado NÃO é criado aqui — ver comentário do DTO
      // (RegisterPassengerPaymentPreferencesDto). Pix é só para
      // reembolso/estorno, nunca para pagar corrida.
      if (dto.paymentPreferences.pixKeyType && dto.paymentPreferences.pixKeyValue) {
        await pixKeyRepo.save(
          pixKeyRepo.create({
            tenantId: dto.tenantId,
            passengerId: savedPassageiro.id,
            keyType: dto.paymentPreferences.pixKeyType,
            keyValue: dto.paymentPreferences.pixKeyValue,
            isPrincipal: true,
          }),
        );
      }

      // RN-040 — consentimentos na MESMA transação, com a versão vigente.
      await this.legalTermsService.registrarAceites(manager, {
        userId: savedUser.id, tenantId: dto.tenantId, ip,
        termos: [
          ...termosVigentes.map((t) => ({ documentType: t.documentType, versao: t.versao })),
          ...(dto.consents.marketing ? [{ documentType: 'MARKETING', versao: MARKETING_OPT_IN_VERSION }] : []),
        ],
      });

      return { user: savedUser, passageiro: savedPassageiro };
    }).catch(async (err) => {
      // Cadastro recusado (e-mail/CPF duplicado, termos, OTP…): não deixa a
      // selfie órfã no storage.
      if (selfie) await this.storage.delete(selfie.provider, selfie.key).catch(() => undefined);
      throw err;
    });

    // Efeitos colaterais não-transacionais (sessão + consentimentos + auditoria
    // + Centro de Indicações) — só depois do commit, mesmo raciocínio de
    // DriverRegistrationService.register(). Passageiro.referredBy acima já
    // grava o campo informativo simples; isto aqui é quem liga o rastreio de
    // status/recompensa de verdade (achado real: só existia pro motorista até
    // agora). Código inválido/de outro tenant é ignorado silenciosamente.
    const tokens = await this.authService.issueTokensForUser(user);
    void this.referralsService.registrarIndicacaoPassageiro(dto.referralCode, dto.tenantId, passageiro.id);

    // BR-PASS-009 — um registro por documento aceito (gravado na transação
    // acima, RN-040). Aqui só a trilha de auditoria.
    void this.auditLogsService.log({
      tenantId: dto.tenantId, userId: user.id, action: 'CONSENT_RECORDED', resource: 'consent_records', resourceId: user.id, ip,
      metadata: { origem: 'autocadastro_passageiro', documentos: termosAceitos, marketing: !!dto.consents.marketing },
    });

    void this.auditLogsService.log({
      tenantId: dto.tenantId,
      userId: user.id,
      action: 'CADASTRO_AUTOATENDIMENTO',
      resource: 'passageiro',
      resourceId: passageiro.id,
      metadata: { descricao: `Passageiro ${passageiro.name} concluiu o autocadastro pelo app` },
    });

    const safeUser = await this.usersService.findOne(user.id);
    return { ...tokens, user: safeUser, passageiro };
  }
}
