import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import { User, UserStatus } from '../users/entities/user.entity';
import { Role } from '../roles/roles.enum';
import { Motorista, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { Veiculo, VeiculoCategoria, VeiculoStatus } from '../veiculos/entities/veiculo.entity';
import { DriverDocument, DriverDocumentStatus } from '../motoristas/entities/driver-document.entity';
import { DriverDocumentType } from '../motoristas/entities/driver-document-type.entity';
import { ServiceCategory, VehicleType } from '../service-categories/entities/service-category.entity';
import { DriverBillingPlan, BillingType } from '../billing-plans/entities/driver-billing-plan.entity';
import { Contract, ContractStatus } from '../contracts/entities/contract.entity';
import { Tenant, TenantStatus } from '../tenants/entities/tenant.entity';
import { CustomService, CustomServiceDisponibilidade, CustomServiceStatus } from '../custom-services/entities/custom-service.entity';
import { DriverServiceOption } from '../motoristas/entities/driver-service-option.entity';
import { hashPassword } from '../common/utils/password.util';
import { isValidCpf, isAtLeast18 } from '../common/utils/cpf.util';
import { AuthService } from '../auth/auth.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ReferralsService } from '../referrals/referrals.service';
import { UsersService } from '../users/users.service';
import { RegisterDriverDto } from './dto/register-driver.dto';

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
  ) {}

  async getDefaultTenant(): Promise<Tenant | null> {
    return this.dataSource.getRepository(Tenant).findOne({ where: { status: TenantStatus.ATIVO }, order: { createdAt: 'ASC' } });
  }

  async getTenantById(tenantId: string): Promise<Tenant | null> {
    return this.dataSource.getRepository(Tenant).findOne({ where: { id: tenantId, status: TenantStatus.ATIVO } });
  }

  async listDocumentTypes(tenantId: string): Promise<DriverDocumentType[]> {
    return this.dataSource.getRepository(DriverDocumentType).find({ where: { tenantId, ativo: true }, order: { ordem: 'ASC' } });
  }

  async listVehicleCategories(tenantId: string): Promise<ServiceCategory[]> {
    return this.dataSource.getRepository(ServiceCategory).find({ where: { tenantId, active: true }, order: { name: 'ASC' } });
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
    const plans = await this.dataSource.getRepository(DriverBillingPlan).find({ where: { tenantId, active: true } });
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

  async register(dto: RegisterDriverDto, ip?: string): Promise<DriverRegistrationResult> {
    if (!isValidCpf(dto.cpf)) throw new BadRequestException('CPF inválido');
    if (!isAtLeast18(dto.birthDate)) throw new BadRequestException('É necessário ser maior de idade para se cadastrar como motorista');
    if (!dto.contractAccepted) throw new BadRequestException('É necessário aceitar o contrato de parceria');

    const { user, motorista } = await this.dataSource.transaction(async (manager: EntityManager) => {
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

      if (await userRepo.findOne({ where: { email: dto.email } })) {
        throw new ConflictException('E-mail já cadastrado');
      }
      if (await motoristaRepo.findOne({ where: { cpf: dto.cpf.replace(/\D/g, '') } })) {
        throw new ConflictException('CPF já cadastrado');
      }

      // Cidade/estado: prioriza o que a Etapa de Endereço colheu (CEP real do
      // motorista, pode ser de outra cidade dentro da mesma operação);
      // sem endereço preenchido, cai pra cidade/estado da franquia (tenant)
      // já resolvida na tela de Localização (ver public-locations.service.ts)
      // — mesmo fallback de PassengerRegistrationService.register(). Sem
      // isso, motorista.city ficava sempre NULL e a coluna "Cidade" da
      // Listagem no Painel Master nunca preenchia, mesmo o cadastro sendo real.
      const tenant = await tenantRepo.findOne({ where: { id: dto.tenantId } });
      if (!tenant) throw new NotFoundException('Operação inválida');

      const categoria = await categoriaRepo.findOne({ where: { id: dto.vehicle.serviceCategoryId, tenantId: dto.tenantId } });
      if (!categoria) throw new NotFoundException('Categoria de veículo inválida para esta operação');

      const plano = await planoRepo.findOne({ where: { id: dto.billingPlanId, tenantId: dto.tenantId, active: true } });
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
      const faltando = tiposObrigatorios.filter((t) => !enviados.has(t.id));
      if (faltando.length > 0) {
        throw new BadRequestException(`Documentos obrigatórios pendentes: ${faltando.map((t) => t.nome).join(', ')}`);
      }

      const passwordHash = await hashPassword(dto.password);
      const savedUser = await userRepo.save(
        userRepo.create({
          tenantId: dto.tenantId,
          name: dto.name,
          email: dto.email,
          phone: dto.phone,
          passwordHash,
          role: Role.DRIVER,
          status: UserStatus.ATIVO,
        }),
      );

      // Motorista precisa existir primeiro — Veiculo referencia motoristaId
      // desde a criação (a coluna é nullable no banco, mas não faz sentido
      // deixar o veículo órfão nem por um instante dentro da própria transação).
      const savedMotorista = await motoristaRepo.save(
        motoristaRepo.create({
          tenantId: dto.tenantId,
          userId: savedUser.id,
          name: dto.name,
          email: dto.email,
          phone: dto.phone,
          cpf: dto.cpf.replace(/\D/g, ''),
          birthDate: new Date(dto.birthDate),
          // Achado real: a Etapa 02 sempre coletou e validou `sexo`
          // (RegisterDriverDto), mas nunca era persistido aqui — Editar
          // Perfil (BR-PROF-001) mostraria o campo sempre vazio pra todo
          // motorista, mesmo quem preencheu no cadastro.
          sexo: dto.sexo,
          zipCode: dto.zipCode,
          country: dto.country,
          address: dto.address,
          addressNumber: dto.addressNumber,
          addressComplement: dto.addressComplement,
          neighborhood: dto.neighborhood,
          city: dto.city ?? tenant.city,
          state: dto.state ?? tenant.state,
          status: MotoristaSatus.PENDENTE,
          profilePhotoUrl: dto.selfieBase64 ? `data:image/jpeg;base64,${stripDataUriPrefix(dto.selfieBase64)}` : undefined,
          pixKey: dto.banking.pixKeyValue,
          pixKeyType: dto.banking.pixKeyType,
          bank: dto.banking.bank,
          agency: dto.banking.agency,
          account: dto.banking.account,
          accountType: dto.banking.accountType,
          contractAcceptedIp: ip ?? null,
          billingPlanId: plano.id,
          contractId: contrato.id,
          contractAcceptedAt: new Date(),
        }),
      );

      await veiculoRepo.save(
        veiculoRepo.create({
          tenantId: dto.tenantId,
          motoristaId: savedMotorista.id,
          placa: dto.vehicle.placa,
          marca: dto.vehicle.marca,
          modelo: dto.vehicle.modelo,
          ano: dto.vehicle.ano,
          cor: dto.vehicle.cor,
          categoria: VEHICLE_TYPE_TO_CATEGORIA[categoria.vehicleType] ?? VeiculoCategoria.ECONOMICO,
          serviceCategoryId: categoria.id,
          status: VeiculoStatus.ATIVO,
        }),
      );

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

      return { user: savedUser, motorista: savedMotorista };
    });

    // Efeitos colaterais não-transacionais (sessão + auditoria + Centro de
    // Indicações) — só depois do commit, mesmo raciocínio de
    // MasterService.onboardFranchise(). Código inválido/de outro tenant é
    // ignorado silenciosamente por registrarIndicacao — nunca bloqueia o cadastro.
    const tokens = await this.authService.issueTokensForUser(user);
    void this.referralsService.registrarIndicacao(dto.referralCode, dto.tenantId, motorista.id);
    void this.auditLogsService.log({
      tenantId: dto.tenantId,
      userId: user.id,
      action: 'CADASTRO_AUTOATENDIMENTO',
      resource: 'motorista',
      resourceId: motorista.id,
      metadata: { descricao: `Motorista ${motorista.name} concluiu o autocadastro pelo app` },
    });

    const safeUser = await this.usersService.findOne(user.id);
    return { ...tokens, user: safeUser, motorista };
  }
}

function stripDataUriPrefix(value: string): string {
  const match = value.match(/^data:[^;]+;base64,(.*)$/s);
  return match ? match[1] : value;
}
