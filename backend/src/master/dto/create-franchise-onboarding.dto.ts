import { Type } from 'class-transformer';
import { IsArray, IsEmail, IsEnum, IsIn, IsNotEmpty, IsNumber, IsObject, IsOptional, IsString, Matches, MinLength, ValidateNested } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CreateTenantDto } from '../../tenants/dto/create-tenant.dto';
import { RoyaltyType } from '../../franchisees/entities/franchisee-royalty.entity';
import { BillingType } from '../../billing-plans/entities/driver-billing-plan.entity';

// P6 (hardening): antes desta implementação o wizard de franquia orquestrava
// ~6 chamadas HTTP sequenciais e independentes a partir do frontend
// (createFranchise → configurarRoyalty → billingPlansService.create →
// putTenantSettings → gateways → createFranchiseAdmin) sem transação nem
// rollback — uma falha no meio deixava tenant/royalty/planos órfãos no banco,
// sem administrador. Este DTO é o corpo único de POST /master/franchises/onboarding,
// que persiste tudo dentro de uma única transação de banco.

export class OnboardingRoyaltyDto {
  @ApiPropertyOptional({ enum: RoyaltyType, default: RoyaltyType.PERCENTUAL })
  @IsOptional() @IsEnum(RoyaltyType)
  royaltyType?: RoyaltyType;

  @ApiPropertyOptional() @IsOptional() @IsNumber() percentual?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() fixedAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() setupFee?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() monthlyFee?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() contractTerm?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() startDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() renewalDate?: string;
  @ApiPropertyOptional() @IsOptional() autoRenew?: boolean;
}

export class OnboardingBillingPlanDto {
  @ApiProperty() @IsNotEmpty() @IsString() name: string;
  @ApiProperty({ enum: BillingType }) @IsEnum(BillingType) billingType: BillingType;
  @ApiProperty() @IsNumber() value: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() secondaryValue?: number;
  @ApiPropertyOptional() @IsOptional() @IsObject() paymentConfig?: Record<string, unknown>;
  // Uma franquia pode oferecer mais de um modelo operacional ao motorista
  // (ex.: Assinatura + Diária) — só um fica `active`, mesmo padrão do wizard.
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  active?: boolean;
}

export class OnboardingGatewayDto {
  @ApiProperty() @IsNotEmpty() @IsString() nome: string;
  @ApiProperty() @IsNotEmpty() @IsString() fornecedor: string;
  @ApiPropertyOptional({ enum: ['Sandbox', 'Produção'] }) @IsOptional() @IsIn(['Sandbox', 'Produção']) ambiente?: 'Sandbox' | 'Produção';
  @ApiPropertyOptional() @IsOptional() @IsString() publicKey?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() secretKey?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() accessToken?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() webhookSecret?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() certificado?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() chavePix?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() servicos?: string[];
}

export class OnboardingAdminDto {
  @ApiProperty() @IsNotEmpty({ message: 'Nome do administrador é obrigatório' }) @IsString() name: string;

  @ApiProperty() @IsEmail({}, { message: 'E-mail do administrador inválido' }) @IsNotEmpty() email: string;

  @ApiPropertyOptional() @IsOptional() @IsString() phone?: string;

  // Mesma política de senha exigida em SECURITY.md §6 (12 caracteres +
  // maiúscula/minúscula/número/especial) — ver também P7, que eleva a mesma
  // regra em CreateUserDto (hoje em 8).
  @ApiProperty({ minLength: 12 })
  @IsNotEmpty({ message: 'Senha é obrigatória' })
  @MinLength(12, { message: 'Senha deve ter no mínimo 12 caracteres' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, {
    message: 'Senha deve conter: maiúscula, minúscula, número e símbolo',
  })
  password: string;
}

export class CreateFranchiseOnboardingDto {
  @ApiProperty({ type: CreateTenantDto })
  @ValidateNested() @Type(() => CreateTenantDto)
  tenant: CreateTenantDto;

  @ApiPropertyOptional({ type: OnboardingRoyaltyDto })
  @IsOptional() @ValidateNested() @Type(() => OnboardingRoyaltyDto)
  royalty?: OnboardingRoyaltyDto;

  @ApiPropertyOptional({ type: [OnboardingBillingPlanDto] })
  @IsOptional() @ValidateNested({ each: true }) @Type(() => OnboardingBillingPlanDto)
  billingPlans?: OnboardingBillingPlanDto[];

  @ApiPropertyOptional({ type: [OnboardingGatewayDto] })
  @IsOptional() @ValidateNested({ each: true }) @Type(() => OnboardingGatewayDto)
  gateways?: OnboardingGatewayDto[];

  @ApiPropertyOptional({ description: 'Pares chave/valor de configuração (Google Maps, WhatsApp, IA — mesmas chaves do wizard atual)' })
  @IsOptional() @IsObject()
  settings?: Record<string, string>;

  @ApiProperty({ type: OnboardingAdminDto })
  @ValidateNested() @Type(() => OnboardingAdminDto)
  admin: OnboardingAdminDto;
}
