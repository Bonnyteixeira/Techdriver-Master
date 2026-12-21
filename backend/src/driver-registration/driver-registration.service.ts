import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import { User, UserStatus } from '../users/entities/user.entity';
import { Role } from '../roles/roles.enum';
import { CnhCategoria, Motorista, MotoristaOrigem, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { VeiculoFoto } from '../veiculos/entities/veiculo-foto.entity';
import { POSICOES_FOTO_VEICULO } from '../veiculos/fotos-posicoes.config';
import { StorageService } from '../storage/storage.service';
import { StoredFile } from '../storage/storage-provider.interface';
import { nomeArquivoSeguro, validarImagemDataUrl } from '../common/utils/imagem-segura.util';
import { Veiculo, VeiculoCategoria, VeiculoStatus } from '../veiculos/entities/veiculo.entity';
import { DriverDocument, DriverDocumentStatus } from '../motoristas/entities/driver-document.entity';
import { DriverDocumentType } from '../motoristas/entities/driver-document-type.entity';
import { ServiceCategory, VehicleType } from '../service-categories/entities/service-category.entity';
import { DriverBillingPlan, BillingType } from '../billing-plans/entities/driver-billing-plan.entity';
import { Contract, ContractStatus } from '../contracts/entities/contract.entity';
import { HOLDING_SLUG, Tenant, TenantStatus } from '../tenants/entities/tenant.entity';
import { CustomService, CustomServiceDisponibilidade, CustomServiceStatus } from '../custom-services/entities/custom-service.entity';
import { DriverServiceOption } from '../motoristas/entities/driver-service-option.entity';
import { DriverPixKey, PixKeyType } from '../motoristas/entities/driver-pix-key.entity';
import { DriverBankAccount, BankAccountType } from '../motoristas/entities/driver-bank-account.entity';
import { normalizarChavePix } from '../common/utils/conta-recebimento.util';
import { hashPassword } from '../common/utils/password.util';
import { isValidCpf, isAtLeast18 } from '../common/utils/cpf.util';
import { AuthService } from '../auth/auth.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ReferralsService } from '../referrals/referrals.service';
import { UsersService } from '../users/users.service';
import { ConsentRecord } from '../lgpd/entities/consent-record.entity';
import { LegalTermsService } from '../legal-terms/legal-terms.service';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';
import { PhoneVerificationService } from '../phone-verification/phone-verification.service';
import { PhoneVerificationPurpose } from '../phone-verification/entities/phone-verification.entity';
import { PublicoTermo } from '../legal-terms/entities/legal-term.entity';
import { CompletarCadastroMotoristaDto, RegisterDriverDto } from './dto/register-driver.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { cadastroPainelIncompleto } from '../motoristas/motorista-cadastro.util';

// Mapeamento de compatibilidade: ServiceCategory.vehicleType (catálogo dinâmico
// por tenant, ex.: "GO"/"PLUS"/"BLACK") → o enum fixo legado VeiculoCategoria
// que o resto do Painel Master ainda lê. `serviceCategoryId` no Veiculo é a
// fonte de verdade real; isto é só pra não deixar `categoria` vazio/errado
// pra telas admin que ainda não migraram.
const VEHICLE_TYPE_TO_CATEGORIA: Record<VehicleType, VeiculoCategoria> = {
  [VehicleType.CARRO]: VeiculoCategoria.ECONOMICO,
  [VehicleType.MOTO]: VeiculoCategoria.MOTO,
  [VehicleType.SUV]: VeiculoCategoria.SUV,
  [VehicleType.VAN]: VeiculoCategoria.VAN,
  [VehicleType.TAXI]: VeiculoCategoria.ECONOMICO,
  [VehicleType.UTILITARIO]: VeiculoCategoria.ECONOMICO,
  [VehicleType.OUTRO]: VeiculoCategoria.ECONOMICO,
};

const DRIVER_CONTRACT_TYPE = 'Contrato de Parceria';
const AUTOCADASTRO_IMAGEM_MAX_BYTES = 3 * 1024 * 1024;

// RN-039 — categoria da CNH compatível com o tipo de veículo da categoria
// escolhida: moto exige A; carro/SUV/táxi/utilitário exige B ou superior;
// van (transporte de passageiros acima de 8 lugares) exige D ou E.
const CNH_POR_VEICULO: Partial<Record<VehicleType, CnhCategoria[]>> = {
  [VehicleType.MOTO]: [CnhCategoria.A, CnhCategoria.AB],
  [VehicleType.CARRO]: [CnhCategoria.B, CnhCategoria.AB, CnhCategoria.C, CnhCategoria.D, CnhCategoria.E],
  [VehicleType.SUV]: [CnhCategoria.B, CnhCategoria.AB, CnhCategoria.C, CnhCategoria.D, CnhCategoria.E],
  [VehicleType.TAXI]: [CnhCategoria.B, CnhCategoria.AB, CnhCategoria.C, CnhCategoria.D, CnhCategoria.E],
  [VehicleType.UTILITARIO]: [CnhCategoria.B, CnhCategoria.AB, CnhCategoria.C, CnhCategoria.D, CnhCategoria.E],
  [VehicleType.VAN]: [CnhCategoria.D, CnhCategoria.E],
};

export function assertCnhAutocadastro(cnhValidade: string, cnhCategoria: CnhCategoria, vehicleType: VehicleType): void {
  const validade = new Date(`${String(cnhValidade).slice(0, 10)}T23:59:59`);
  if (Number.isNaN(validade.getTime())) throw new BadRequestException('Validade da CNH inválida');
  if (validade < new Date()) throw new BadRequestException('CNH vencida — renove a habilitação antes de se cadastrar');
  const aceitas = CNH_POR_VEICULO[vehicleType];
  if (aceitas && !aceitas.includes(cnhCategoria)) {
    throw new BadRequestException(`A categoria ${cnhCategoria} da CNH não habilita o tipo de veículo escolhido (aceitas: ${aceitas.join(', ')})`);
  }
}

export interface DriverRegistrationResult {
  access_token: string;
  refresh_token: string;
  user: User;
  motorista: Motorista;
}

export interface DriverServiceOptionDto {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  additionalValue: number | null;
  pricingType: string | null;
}

function mapCustomServiceToOptionDto(s: CustomService): DriverServiceOptionDto {
  const precificacao = s.config?.precificacao as { tipo?: string; valor?: number } | undefined;
  return {
    id: s.id,
    name: s.nome,
    description: s.descricao ?? null,
    icon: s.icone,
    additionalValue: precificacao?.valor ?? null,
    pricingType: precificacao?.tipo ?? null,
  };
}

@Injectable()
export class DriverRegistrationService {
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
    private readonly notificationsService: NotificationsService,
  ) {}

  // F0-04 — imagens do autocadastro passam pelo StorageService (local = data
  // URL como antes; s3 = objeto no bucket), nunca mais base64 cru montado à
  // mão. Valida o tipo real pelos bytes e o tamanho antes de subir.
  private async subirImagem(dataUrlOuBase64: string, nome: string, folder: string): Promise<StoredFile> {
    const dataUrl = /^data:/.test(dataUrlOuBase64) ? dataUrlOuBase64 : `data:image/jpeg;base64,${dataUrlOuBase64}`;
    const img = await validarImagemDataUrl(dataUrl, AUTOCADASTRO_IMAGEM_MAX_BYTES);
    return this.storage.upload({ dataUrl: img.dataUrl, fileName: nomeArquivoSeguro(undefined, `${nome}.${img.mime.split('/')[1]}`), mimeType: img.mime, folder });
  }

  // F0-06 — a Holding (Matriz) nunca é operação de cadastro, mesmo ATIVA.
  async getTenantById(tenantId: string): Promise<Tenant | null> {
    const tenant = await this.dataSource.getRepository(Tenant).findOne({ where: { id: tenantId, status: TenantStatus.ATIVO } });
    return tenant && tenant.slug !== HOLDING_SLUG ? tenant : null;
  }

  async listDocumentTypes(tenantId: string): Promise<DriverDocumentType[]> {
    return this.dataSource.getRepository(DriverDocumentType).find({ where: { tenantId, ativo: true }, order: { ordem: 'ASC' } });
  }

  // CAT-07 — endpoint PÚBLICO (autocadastro): só o mínimo pra Etapa 03.
  // Nunca expõe a precificação (baseFare/pricePerKm/taxas) de nenhuma franquia.
  async listVehicleCategories(tenantId: string): Promise<
    Array<{
      id: string; name: string; description: string | null;
      vehicleType: string; iconUrl: string | null; mainImageUrl: string | null;
    }>
  > {
    const cats = await this.dataSource.getRepository(ServiceCategory).find({
      where: { tenantId, active: true },
      order: { name: 'ASC' },
      select: { id: true, name: true, description: true, vehicleType: true, iconUrl: true, mainImageUrl: true },
    });
    return cats.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description ?? null,
      vehicleType: c.vehicleType,
      iconUrl: c.iconUrl ?? null,
      mainImageUrl: c.mainImageUrl ?? null,
    }));
  }

  // Etapa 05 — Serviços Personalizados (Pet Friendly, Cadeirinha, Ar
  // Condicionado etc.) NÃO são hardcoded: reaproveita o catálogo real que a
  // franquia já cadastra no Painel Master (backend/src/custom-services —
  // mesma entidade CustomService/tabela custom_services), filtrado só pelo
  // que se aplica a motorista. Nenhum registro fixo é criado por este código.
  async listServiceOptions(tenantId: string): Promise<DriverServiceOptionDto[]> {
    const servicos = await this.dataSource.getRepository(CustomService).find({
      where: [
        { tenantId, status: CustomServiceStatus.ATIVO, disponibilidade: CustomServiceDisponibilidade.MOTORISTA },
        { tenantId, status: CustomServiceStatus.ATIVO, disponibilidade: CustomServiceDisponibilidade.AMBOS },
      ],
      order: { ordem: 'ASC' },
    });
    return servicos.map(mapCustomServiceToOptionDto);
  }

  async getContract(tenantId: string): Promise<Contract> {
    const contract = await this.dataSource
      .getRepository(Contract)
      .createQueryBuilder('c')
      .where('c.tenant_id = :tenantId', { tenantId })
      .andWhere('c.contract_type = :type', { type: DRIVER_CONTRACT_TYPE })
      .andWhere('c.status IN (:...status)', { status: [ContractStatus.ATIVO, ContractStatus.PENDENTE_ASSINATURA] })
      .orderBy('c.created_at', 'DESC')
      .getOne();
    if (!contract) throw new NotFoundException('Nenhum contrato de parceria configurado para esta operação ainda.');
    return contract;
  }

  async listBillingModalities(tenantId: string): Promise<{ flags: Record<string, boolean>; plans: DriverBillingPlan[] }> {
    // Etapa 09 — TODAS as modalidades que a franquia configurou (Assinatura /
    // Diária / Híbrido / Porcentagem), pro motorista escolher qual vai seguir.
    // O flag `active` do plano só marca o "Plano Principal" da franquia (default
    // do cálculo de comissão quando o motorista não tem plano próprio) — não é
    // filtro de exibição aqui, senão só a Assinatura Principal apareceria.
    const plans = await this.dataSource
      .getRepository(DriverBillingPlan)
      .find({ where: { tenantId }, order: { createdAt: 'ASC' } });
    const has = (t: BillingType) => plans.some((p) => p.billingType === t);
    return {
      flags: {
        mensal: has(BillingType.MONTHLY_SUBSCRIPTION),
        hibrido: has(BillingType.HYBRID),
        porcentagem: has(BillingType.COMMISSION),
        diaria: has(BillingType.DAILY_FEE),
      },
      plans,
    };
  }

  // RN-075 / D8 — passageiro que vira motorista com a MESMA conta. Reaproveita
  // todo o autocadastro (CNH, veículo, documentos, contrato, termos, prontidão);
  // só não cria usuário novo: e-mail/tenant vêm da conta autenticada e o
  // telefone já provado no cadastro de passageiro dispensa novo OTP.
  async registerExistingAccount(userId: string, dto: Omit<RegisterDriverDto, 'email' | 'password' | 'tenantId' | 'phoneVerificationToken'> & { phoneVerificationToken?: string }, ip?: string): Promise<{ motorista: Motorista }> {
    const conta = await this.dataSource.getRepository(User).findOne({ where: { id: userId } });
    if (!conta || !conta.tenantId) throw new NotFoundException('Conta não encontrada');
    if (conta.role !== Role.PASSENGER) throw new BadRequestException('Só uma conta de passageiro pode criar o perfil de motorista por aqui');
    const { motorista } = await this.register({ ...dto, email: conta.email, password: '', tenantId: conta.tenantId } as RegisterDriverDto, ip, conta);
    return { motorista };
  }

  // "Completar cadastro" — motorista criado pelo PAINEL (MotoristasService.create
  // gera conta DRIVER com senha temporária). Ele entra no app, troca a senha e
  // preenche aqui o que faltou: dados pessoais/CNH, endereço, foto, veículo,
  // documentos, serviços, conta de recebimento, contrato, termos e modalidade.
  // Reaproveita a MESMA transação do autocadastro (mesmas validações), só que
  // atualizando o motorista existente em vez de criar outro. Marcador de
  // "incompleto": origem PAINEL e sem aceite de contrato (todo autocadastro
  // grava contractAcceptedAt — o cadastro do painel nunca grava).
  async getCompletarCadastro(userId: string) {
    const motorista = await this.dataSource.getRepository(Motorista).findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');
    const conta = await this.dataSource.getRepository(User).findOne({ where: { id: userId } });
    const veiculos = await this.dataSource.getRepository(Veiculo).find({ where: { motoristaId: motorista.id } });
    const docs = await this.dataSource.getRepository(DriverDocument).find({ where: { motoristaId: motorista.id } });
    const ultimoPorTipo = new Map<string, DriverDocument>();
    for (const d of docs) {
      const atual = ultimoPorTipo.get(d.tipoDocumentoId);
      if (!atual || new Date((d as any).createdAt ?? 0) >= new Date((atual as any).createdAt ?? 0)) ultimoPorTipo.set(d.tipoDocumentoId, d);
    }
    const dataIso = (v: unknown) => (v ? new Date(v as string).toISOString().slice(0, 10) : null);
    return {
      incompleto: cadastroPainelIncompleto(motorista),
      tenantId: motorista.tenantId,
      telefoneVerificado: !!conta?.phoneVerifiedAt,
      temFoto: !!motorista.profilePhotoUrl,
      dados: {
        name: motorista.name, email: motorista.email, phone: motorista.phone ?? conta?.phone ?? null,
        cpf: motorista.cpf ? String(motorista.cpf).replace(/\D/g, '') : null,
        birthDate: dataIso(motorista.birthDate), sexo: motorista.sexo ?? null,
        cnhNumero: motorista.cnhNumber ?? null, cnhCategoria: motorista.cnhCategory ?? null, cnhValidade: dataIso(motorista.cnhExpiry),
        zipCode: motorista.zipCode ?? null, country: motorista.country ?? null, address: motorista.address ?? null,
        addressNumber: motorista.addressNumber ?? null, addressComplement: motorista.addressComplement ?? null,
        neighborhood: motorista.neighborhood ?? null, city: motorista.city ?? null, state: motorista.state ?? null,
        pixKeyType: motorista.pixKeyType ?? null, pixKeyValue: motorista.pixKey ?? null,
        bank: motorista.bank ?? null, agency: motorista.agency ?? null, account: motorista.account ?? null, accountType: motorista.accountType ?? null,
      },
      veiculo: veiculos[0] ? { placa: veiculos[0].placa, marca: veiculos[0].marca, modelo: veiculos[0].modelo } : null,
      // Documento já enviado (e não reprovado) conta como entregue no wizard.
      documentosEntregues: [...ultimoPorTipo.values()].filter((d) => d.status !== DriverDocumentStatus.REPROVADO).map((d) => d.tipoDocumentoId),
    };
  }

  async completarCadastroPainel(userId: string, dto: CompletarCadastroMotoristaDto, ip?: string): Promise<{ motorista: Motorista }> {
    const conta = await this.dataSource.getRepository(User).findOne({ where: { id: userId } });
    if (!conta || !conta.tenantId) throw new NotFoundException('Conta não encontrada');
    const motorista = await this.dataSource.getRepository(Motorista).findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');
    if (!cadastroPainelIncompleto(motorista)) throw new ConflictException('Seu cadastro já está completo');
    const { motorista: atualizado } = await this.register(
      { ...dto, email: conta.email, password: '', tenantId: motorista.tenantId } as unknown as RegisterDriverDto,
      ip, conta, motorista,
    );
    return { motorista: atualizado };
  }

  async register(dto: RegisterDriverDto, ip?: string, contaExistente?: User, motoristaExistente?: Motorista): Promise<DriverRegistrationResult> {
    if (!isValidCpf(dto.cpf)) throw new BadRequestException('CPF inválido');
    if (!isAtLeast18(dto.birthDate)) throw new BadRequestException('É necessário ser maior de idade para se cadastrar como motorista');
    if (!dto.contractAccepted) throw new BadRequestException('É necessário aceitar o contrato de parceria');
    if (!dto.lgpdAccepted) throw new BadRequestException('É necessário autorizar o tratamento dos dados pessoais (LGPD)');
    // Conta de recebimento obrigatória e utilizável pelo gateway de repasse
    // (saque automático) — chave Pix validada pelo tipo ANTES de criar qualquer coisa.
    let chavePix: { tipo: string; valor: string };
    try {
      chavePix = normalizarChavePix(dto.banking.pixKeyType, dto.banking.pixKeyValue);
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }

    // F0-04 — posições de foto válidas e sem repetição, antes de subir qualquer coisa.
    const posicoes = new Set(POSICOES_FOTO_VEICULO.map((p) => p.tipo));
    const fotosVeiculo = dto.vehiclePhotos ?? [];
    if (fotosVeiculo.some((f) => !posicoes.has(f.tipo)) || new Set(fotosVeiculo.map((f) => f.tipo)).size !== fotosVeiculo.length) {
      throw new BadRequestException(`Posição de foto do veículo inválida ou repetida. Use: ${[...posicoes].join(', ')}.`);
    }

    // RN-036 — só autocadastra em operação pronta para receber motoristas
    // (contrato, tipos de documento, modalidade, tarifa).
    await this.tenantReadiness.assertPronto(dto.tenantId, 'MOTORISTA');

    // F0-04 — sobe selfie e fotos do veículo ANTES da transação (storage é
    // externo); se o cadastro falhar, os objetos enviados são apagados.
    const enviados: StoredFile[] = [];
    const pasta = `motoristas/${dto.tenantId}/autocadastro/${Date.now()}`;
    let selfie: StoredFile | null = null;
    const fotosSubidas: Array<{ tipo: string; stored: StoredFile; mime: string; tamanho: number }> = [];
    try {
      if (dto.selfieBase64) { selfie = await this.subirImagem(dto.selfieBase64, 'selfie', pasta); enviados.push(selfie); }
      for (const f of fotosVeiculo) {
        const img = await validarImagemDataUrl(f.dataUrl, AUTOCADASTRO_IMAGEM_MAX_BYTES);
        const stored = await this.storage.upload({ dataUrl: img.dataUrl, fileName: nomeArquivoSeguro(undefined, `${f.tipo.toLowerCase()}.${img.mime.split('/')[1]}`), mimeType: img.mime, folder: `${pasta}/veiculo` });
        enviados.push(stored);
        fotosSubidas.push({ tipo: f.tipo, stored, mime: img.mime, tamanho: img.buffer.length });
      }
    } catch (e) {
      await Promise.all(enviados.map((s) => this.storage.delete(s.provider, s.key).catch(() => undefined)));
      throw e;
    }
    const principal = POSICOES_FOTO_VEICULO.find((p) => p.principal)?.tipo;

    let resultado: { user: User; motorista: Motorista };
    try {
    resultado = await this.dataSource.transaction(async (manager: EntityManager) => {
      // RN-040 — documentos legais do motorista na versão vigente.
      const termosVigentes = await this.legalTermsService.validarAceites(PublicoTermo.MOTORISTA, dto.termos, manager);
      const userRepo = manager.getRepository(User);
      const veiculoRepo = manager.getRepository(Veiculo);
      const motoristaRepo = manager.getRepository(Motorista);
      const documentoRepo = manager.getRepository(DriverDocument);
      const tipoDocumentoRepo = manager.getRepository(DriverDocumentType);
      const categoriaRepo = manager.getRepository(ServiceCategory);
      const planoRepo = manager.getRepository(DriverBillingPlan);
      const contratoRepo = manager.getRepository(Contract);
      const tenantRepo = manager.getRepository(Tenant);
      const customServiceRepo = manager.getRepository(CustomService);
      const driverServiceOptionRepo = manager.getRepository(DriverServiceOption);

      if (!contaExistente && await userRepo.findOne({ where: { email: dto.email } })) {
        throw new ConflictException('E-mail já cadastrado');
      }
      if (contaExistente && !motoristaExistente && await motoristaRepo.findOne({ where: { userId: contaExistente.id } })) {
        throw new ConflictException('Esta conta já tem perfil de motorista');
      }
      // "Completar cadastro": o próprio motorista não conflita consigo mesmo.
      const deOutroMotorista = (m: Motorista | null) => !!m && m.id !== motoristaExistente?.id;
      if (deOutroMotorista(await motoristaRepo.findOne({ where: { cpf: dto.cpf.replace(/\D/g, '') } }))) {
        throw new ConflictException('CPF já cadastrado');
      }
      if (deOutroMotorista(await motoristaRepo.findOne({ where: { cnhNumber: dto.cnhNumero } }))) {
        throw new ConflictException('CNH já cadastrada');
      }
      // V-09 (hardening Veículos): identidade veicular única — o cadastro
      // administrativo (VeiculosService) já checava placa; o autocadastro não
      // checava nada, permitindo "clonar" um veículo já aprovado (inclusive de
      // outra franquia). O wizard só coleta placa (renavam/chassi não estão no
      // RegisterDriverVehicleDto), então só a placa é verificável aqui.
      // No "completar cadastro" o veículo pode ter sido cadastrado pela franquia.
      if (dto.vehicle && await veiculoRepo.findOne({ where: { placa: dto.vehicle.placa } })) {
        throw new ConflictException('Placa já cadastrada em outro veículo');
      }

      // Cidade/estado: prioriza o que a Etapa de Endereço colheu (CEP real do
      // motorista, pode ser de outra cidade dentro da mesma operação);
      // sem endereço preenchido, cai pra cidade/estado da franquia (tenant)
      // já resolvida na tela de Localização (ver public-locations.service.ts)
      // — mesmo fallback de PassengerRegistrationService.register(). Sem
      // isso, motorista.city ficava sempre NULL e a coluna "Cidade" da
      // Listagem no Painel Master nunca preenchia, mesmo o cadastro sendo real.
      // M-15: só autocadastra em operação ATIVA (mesma regra de getTenantById,
      // que a listagem pública de localização já aplica) — antes um payload
      // manipulado apontava pra tenant PENDENTE/suspenso/arquivado.
      const tenant = await tenantRepo.findOne({ where: { id: dto.tenantId, status: TenantStatus.ATIVO } });
      // F0-06 — a Holding não é operação de cadastro (payload manipulado).
      if (!tenant || tenant.slug === HOLDING_SLUG) throw new NotFoundException('Operação inválida ou indisponível para autocadastro');

      // RN-038 — telefone provado por OTP (uso único) e único na operação.
      // Conta existente (RN-075) com o MESMO telefone já verificado não refaz o OTP.
      const mesmoTelefoneVerificado = !!contaExistente?.phoneVerifiedAt
        && String(contaExistente.phone ?? '').replace(/\D/g, '') === String(dto.phone ?? '').replace(/\D/g, '');
      if (!mesmoTelefoneVerificado) {
        await this.phoneVerificationService.consumir(manager, dto.phoneVerificationToken, {
          tenantId: dto.tenantId, phone: dto.phone, purpose: PhoneVerificationPurpose.CADASTRO_MOTORISTA,
        });
      }

      // Sem veículo no corpo só é aceito no "completar cadastro" quando a
      // franquia já cadastrou um veículo para o motorista — a CNH é conferida
      // contra a categoria DESSE veículo.
      let categoria: ServiceCategory | null;
      if (dto.vehicle) {
        categoria = await categoriaRepo.findOne({ where: { id: dto.vehicle.serviceCategoryId, tenantId: dto.tenantId } });
        if (!categoria) throw new NotFoundException('Categoria de veículo inválida para esta operação');
      } else {
        const veiculoDaFranquia = motoristaExistente
          ? await veiculoRepo.findOne({ where: { motoristaId: motoristaExistente.id } })
          : null;
        if (!veiculoDaFranquia) throw new BadRequestException('Informe os dados do seu veículo');
        categoria = veiculoDaFranquia.serviceCategoryId
          ? await categoriaRepo.findOne({ where: { id: veiculoDaFranquia.serviceCategoryId, tenantId: dto.tenantId } })
          : null;
      }
      if (categoria) assertCnhAutocadastro(dto.cnhValidade, dto.cnhCategoria, categoria.vehicleType);
      else assertCnhAutocadastro(dto.cnhValidade, dto.cnhCategoria, VehicleType.OUTRO);

      // Qualquer modalidade configurada pela franquia serve — não só o "Plano
      // Principal" (`active`). A escolha do motorista é gravada em
      // `motorista.billingPlanId` e é ela que rege a comissão das corridas dele.
      const plano = await planoRepo.findOne({ where: { id: dto.billingPlanId, tenantId: dto.tenantId } });
      if (!plano) throw new NotFoundException('Modalidade operacional inválida para esta operação');

      const contrato = await contratoRepo.findOne({ where: { id: dto.contractId, tenantId: dto.tenantId } });
      if (!contrato) throw new NotFoundException('Contrato inválido para esta operação');

      // Etapa 05 — Serviços Personalizados (opcional). Cada id precisa
      // pertencer ao tenant e continuar disponível para motorista — evita que
      // um serviço de outra franquia, um já arquivado/desativado, ou um
      // exclusivo de passageiro seja vinculado via payload manipulado.
      const selectedServiceIds = dto.selectedServiceOptions ?? [];
      let servicosSelecionados: CustomService[] = [];
      if (selectedServiceIds.length > 0) {
        servicosSelecionados = await customServiceRepo.find({
          where: [
            { id: In(selectedServiceIds), tenantId: dto.tenantId, status: CustomServiceStatus.ATIVO, disponibilidade: CustomServiceDisponibilidade.MOTORISTA },
            { id: In(selectedServiceIds), tenantId: dto.tenantId, status: CustomServiceStatus.ATIVO, disponibilidade: CustomServiceDisponibilidade.AMBOS },
          ],
        });
        const encontrados = new Set(servicosSelecionados.map((s) => s.id));
        const invalidos = selectedServiceIds.filter((id) => !encontrados.has(id));
        if (invalidos.length > 0) {
          throw new BadRequestException('Um ou mais serviços personalizados selecionados são inválidos para esta operação.');
        }
      }

      const tiposObrigatorios = await tipoDocumentoRepo.find({ where: { tenantId: dto.tenantId, ativo: true, obrigatorio: true } });
      const enviados = new Set(dto.documents.map((d) => d.tipoDocumentoId));
      // "Completar cadastro": documento que a franquia já anexou (e não foi
      // reprovado) conta como entregue.
      if (motoristaExistente) {
        const jaEnviados = await documentoRepo.find({ where: { motoristaId: motoristaExistente.id } });
        for (const d of jaEnviados) if (d.status !== DriverDocumentStatus.REPROVADO) enviados.add(d.tipoDocumentoId);
      }
      const faltando = tiposObrigatorios.filter((t) => !enviados.has(t.id));
      if (faltando.length > 0) {
        throw new BadRequestException(`Documentos obrigatórios pendentes: ${faltando.map((t) => t.nome).join(', ')}`);
      }

      const savedUser = contaExistente
        ? await (async () => {
          // RN-075 — mesma conta: só ganha o perfil DRIVER (papel ativo não muda).
          await manager.query(
            `UPDATE users SET perfis_app = (SELECT ARRAY(SELECT DISTINCT unnest(perfis_app || ARRAY['DRIVER', role::text]::varchar(20)[]))) WHERE id = $1`,
            [contaExistente.id],
          );
          // "Completar cadastro": nome/telefone informados agora passam a ser os
          // da conta (login e notificações usam users.*); telefone recém-provado
          // por OTP fica registrado como verificado.
          if (motoristaExistente) {
            await userRepo.update(contaExistente.id, {
              name: dto.name, phone: dto.phone,
              ...(mesmoTelefoneVerificado ? {} : { phoneVerifiedAt: new Date() }),
            });
          }
          return contaExistente;
        })()
        : await userRepo.save(
        userRepo.create({
          tenantId: dto.tenantId,
          name: dto.name,
          email: dto.email,
          phone: dto.phone,
          passwordHash: await hashPassword(dto.password),
          role: Role.DRIVER,
          perfisApp: [Role.DRIVER],
          status: UserStatus.ATIVO,
          phoneVerifiedAt: new Date(),
        }),
      );

      // Motorista precisa existir primeiro — Veiculo referencia motoristaId
      // desde a criação (a coluna é nullable no banco, mas não faz sentido
      // deixar o veículo órfão nem por um instante dentro da própria transação).
      // "Completar cadastro": atualiza o MESMO motorista criado pelo painel
      // (mantém id, origem PAINEL, status e histórico); senão cria um novo.
      const camposMotorista = {
          tenantId: dto.tenantId,
          userId: savedUser.id,
          name: dto.name,
          email: dto.email,
          phone: dto.phone,
          cpf: dto.cpf.replace(/\D/g, ''),
          birthDate: new Date(`${dto.birthDate.slice(0, 10)}T12:00:00Z`),
          // Achado real: a Etapa 02 sempre coletou e validou `sexo`
          // (RegisterDriverDto), mas nunca era persistido aqui — Editar
          // Perfil (BR-PROF-001) mostraria o campo sempre vazio pra todo
          // motorista, mesmo quem preencheu no cadastro.
          sexo: dto.sexo,
          // RN-039 — CNH coletada no autocadastro (exigida pela ativação).
          cnhNumber: dto.cnhNumero,
          cnhCategory: dto.cnhCategoria,
          cnhExpiry: new Date(`${dto.cnhValidade.slice(0, 10)}T12:00:00Z`),
          zipCode: dto.zipCode,
          country: dto.country,
          address: dto.address,
          addressNumber: dto.addressNumber,
          addressComplement: dto.addressComplement,
          neighborhood: dto.neighborhood,
          city: dto.city ?? tenant.city,
          state: dto.state ?? tenant.state,
          pixKey: chavePix.valor,
          pixKeyType: dto.banking.pixKeyType,
          bank: dto.banking.bank,
          agency: dto.banking.agency,
          account: dto.banking.account,
          accountType: dto.banking.accountType,
          contractAcceptedIp: ip ?? null,
          billingPlanId: plano.id,
          contractId: contrato.id,
          contractAcceptedAt: new Date(),
      };
      const savedMotorista = motoristaExistente
        ? await motoristaRepo.save(motoristaRepo.merge(motoristaExistente, {
          ...camposMotorista,
          profilePhotoUrl: selfie?.url ?? motoristaExistente.profilePhotoUrl,
        } as Partial<Motorista>))
        : await motoristaRepo.save(motoristaRepo.create({
          ...camposMotorista,
          status: MotoristaSatus.PENDENTE,
          origem: MotoristaOrigem.AUTOCADASTRO,
          profilePhotoUrl: selfie?.url ?? undefined,
        } as Partial<Motorista>));

      // Conta de recebimento informada agora vira a PRINCIPAL (a franquia pode
      // já ter cadastrado outra pelo painel — deixa de ser a principal).
      if (motoristaExistente) {
        await manager.getRepository(DriverPixKey).update({ driverId: savedMotorista.id, isPrincipal: true }, { isPrincipal: false });
        await manager.getRepository(DriverBankAccount).update({ driverId: savedMotorista.id, isPrincipal: true }, { isPrincipal: false });
      }

      // Formas de Recebimento — a conta de recebimento do cadastro nasce como
      // registro PRINCIPAL nas tabelas usadas pelo saque automático (antes só
      // ficava nas colunas legadas do motorista e a chave nunca era validada).
      // Titular da conta = o próprio motorista (nome/CPF já validados acima);
      // sem código do banco (o cadastro coleta só o nome), a conta fica como
      // referência — o repasse automático usa a chave Pix.
      await manager.getRepository(DriverPixKey).save(manager.getRepository(DriverPixKey).create({
        tenantId: dto.tenantId, driverId: savedMotorista.id,
        keyType: chavePix.tipo as PixKeyType, keyValue: chavePix.valor, isPrincipal: true,
      }));
      await manager.getRepository(DriverBankAccount).save(manager.getRepository(DriverBankAccount).create({
        tenantId: dto.tenantId, driverId: savedMotorista.id,
        bankCode: null, bankName: dto.banking.bank.trim(),
        accountType: (dto.banking.accountType as string) as BankAccountType,
        agency: dto.banking.agency.trim(), account: dto.banking.account.trim(), accountDigit: null,
        holderName: dto.name.trim(), holderCpf: dto.cpf.replace(/\D/g, ''), isPrincipal: true,
      }));

      // "Completar cadastro" sem veículo no corpo = a franquia já cadastrou um
      // (validado acima); nada a criar.
      const savedVeiculo = dto.vehicle && categoria ? await veiculoRepo.save(
        veiculoRepo.create({
          tenantId: dto.tenantId,
          motoristaId: savedMotorista.id,
          // F0-04 — foto principal (FRONTAL) do autocadastro.
          fotoUrl: fotosSubidas.find((f) => f.tipo === principal)?.stored.url,
          placa: dto.vehicle.placa,
          marca: dto.vehicle.marca,
          modelo: dto.vehicle.modelo,
          ano: dto.vehicle.ano,
          cor: dto.vehicle.cor,
          categoria: VEHICLE_TYPE_TO_CATEGORIA[categoria.vehicleType] ?? VeiculoCategoria.ECONOMICO,
          serviceCategoryId: categoria.id,
          // TD-M17 (Remediação Go-Live): veículo do autocadastro NÃO nasce ATIVO.
          // O wizard público só coleta placa/marca/modelo/ano/cor — sem CRLV,
          // seguro nem vistoria. Nasce INATIVO; a franquia ativa explicitamente
          // (PATCH /veiculos/:id/activate) depois de conferir os documentos.
          // Enquanto o veículo não estiver ATIVO, assertDriverEligibility
          // ("≥1 veículo ativo") impede a ativação do motorista — que fica
          // PENDENTE e portanto não fica online nem aceita corridas.
          status: VeiculoStatus.INATIVO,
        }),
      ) : null;

      // F0-04 — demais fotos do veículo na mesma tabela do painel (veiculo_fotos).
      const fotoRepo = manager.getRepository(VeiculoFoto);
      for (const f of savedVeiculo ? fotosSubidas.filter((x) => x.tipo !== principal) : []) {
        await fotoRepo.save(fotoRepo.create({
          tenantId: dto.tenantId, veiculoId: savedVeiculo.id, tipo: f.tipo, nome: `${f.tipo.toLowerCase()}.${f.mime.split('/')[1]}`,
          mime: f.mime, tamanho: f.tamanho, url: f.stored.url, storageKey: f.stored.key, provider: f.stored.provider, enviadoPor: savedUser.id,
        }));
      }

      for (const doc of dto.documents) {
        await documentoRepo.save(
          documentoRepo.create({
            tenantId: dto.tenantId,
            motoristaId: savedMotorista.id,
            tipoDocumentoId: doc.tipoDocumentoId,
            arquivoBase64: doc.arquivoBase64,
            arquivoNome: doc.arquivoNome,
            status: DriverDocumentStatus.PENDENTE,
          }),
        );
      }

      for (const servico of servicosSelecionados) {
        await driverServiceOptionRepo.save(
          driverServiceOptionRepo.create({
            tenantId: dto.tenantId,
            driverId: savedMotorista.id,
            serviceOptionId: servico.id,
            active: true,
          }),
        );
      }

      // P0-23 — consentimentos gravados NA MESMA transação do cadastro: não
      // existe motorista autocadastrado sem o registro do aceite (antes nenhum
      // era gravado). Um registro por documento aceito, como no passageiro
      // (BR-PASS-009); o contrato guarda a versão do próprio contrato aceito.
      const consentRepo = manager.getRepository(ConsentRecord);
      await consentRepo.save(consentRepo.create({
        userId: savedUser.id, tenantId: dto.tenantId, documentType: 'CONTRATO_PARCERIA',
        termVersion: `${contrato.id}@v${contrato.version ?? 1}`, ip: ip ?? undefined, consentedAt: new Date(),
      }));
      // RN-040 — LGPD e demais documentos do motorista, na versão vigente.
      await this.legalTermsService.registrarAceites(manager, {
        userId: savedUser.id, tenantId: dto.tenantId, ip,
        termos: termosVigentes.map((t) => ({ documentType: t.documentType, versao: t.versao })),
      });

      return { user: savedUser, motorista: savedMotorista };
    });
    } catch (e) {
      await Promise.all(enviados.map((s) => this.storage.delete(s.provider, s.key).catch(() => undefined)));
      throw e;
    }
    const { user, motorista } = resultado;

    // Efeitos colaterais não-transacionais (sessão + auditoria + Centro de
    // Indicações) — só depois do commit, mesmo raciocínio de
    // MasterService.onboardFranchise(). Código inválido/de outro tenant é
    // ignorado silenciosamente por registrarIndicacao — nunca bloqueia o cadastro.
    // Conta existente (RN-075) continua com a sessão atual; o app troca de
    // perfil depois (POST /auth/profiles/switch).
    const tokens = contaExistente ? { access_token: '', refresh_token: '' } : await this.authService.issueTokensForUser(user);
    void this.referralsService.registrarIndicacao(dto.referralCode, dto.tenantId, motorista.id);
    void this.auditLogsService.log({
      tenantId: dto.tenantId,
      userId: user.id,
      action: motoristaExistente ? 'CADASTRO_COMPLETADO_APP' : 'CADASTRO_AUTOATENDIMENTO',
      resource: 'motorista',
      resourceId: motorista.id,
      metadata: { descricao: motoristaExistente
        ? `Motorista ${motorista.name} completou pelo app o cadastro iniciado no painel`
        : `Motorista ${motorista.name} concluiu o autocadastro pelo app` },
    });
    // Aviso à equipe que aprova (sino do painel + tempo real) — só depois do commit.
    void this.notificationsService
      .avisarCadastroMotoristaParaAnalise({ id: motorista.id, name: motorista.name, tenantId: dto.tenantId }, motoristaExistente ? 'COMPLETOU_NO_APP' : 'AUTOCADASTRO')
      .catch(() => undefined);
    void this.auditLogsService.log({
      tenantId: dto.tenantId, userId: user.id, action: 'CONSENT_RECORDED', resource: 'consent_records', resourceId: user.id, ip,
      metadata: { documentos: ['CONTRATO_PARCERIA', 'LGPD'], origem: motoristaExistente ? 'completar_cadastro_motorista' : 'autocadastro_motorista' },
    });

    const safeUser = await this.usersService.findOne(user.id);
    return { ...tokens, user: safeUser, motorista };
  }
}
