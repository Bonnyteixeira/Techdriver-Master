import { Type } from 'class-transformer';
import { IsArray, IsObject, IsOptional, IsString, ValidateNested } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { UpdateTenantDto } from '../../tenants/dto/update-tenant.dto';
import { OnboardingBillingPlanDto, OnboardingGatewayDto, OnboardingRoyaltyDto } from './create-franchise-onboarding.dto';

// Edição pós-cadastro pelo MESMO wizard do onboarding (PUT /master/franchises/:id/wizard).
// Tudo opcional: cada bloco presente é aplicado; ausente = não mexe. Roda numa
// transação única, como o onboarding. O administrador NÃO é editado aqui —
// usuários ficam na aba Usuários e a troca de dono em "Transferir franquia".
export class UpdateFranchiseWizardDto {
  @ApiPropertyOptional({ type: UpdateTenantDto })
  @IsOptional() @ValidateNested() @Type(() => UpdateTenantDto)
  tenant?: UpdateTenantDto;

  @ApiPropertyOptional({ type: OnboardingRoyaltyDto })
  @IsOptional() @ValidateNested() @Type(() => OnboardingRoyaltyDto)
  royalty?: OnboardingRoyaltyDto;

  // Lista COMPLETA das modalidades de cobrança que a franquia passa a oferecer
  // (uma por billingType). Modalidade existente é atualizada no lugar (o id
  // não muda — motoristas continuam vinculados); nova é criada; a que saiu da
  // lista é removida só se nenhum motorista/assinatura a usa.
  @ApiPropertyOptional({ type: [OnboardingBillingPlanDto] })
  @IsOptional() @ValidateNested({ each: true }) @Type(() => OnboardingBillingPlanDto)
  billingPlans?: OnboardingBillingPlanDto[];

  // Gateways NOVOS (os existentes são removidos/testados pelas rotas próprias de payment-providers).
  @ApiPropertyOptional({ type: [OnboardingGatewayDto] })
  @IsOptional() @ValidateNested({ each: true }) @Type(() => OnboardingGatewayDto)
  gatewaysNovos?: OnboardingGatewayDto[];

  @ApiPropertyOptional({ description: 'Configurações de integração (chave/valor) gravadas no escopo da franquia' })
  @IsOptional() @IsObject()
  settings?: Record<string, string>;

  @ApiPropertyOptional({ type: [String], description: 'Chaves de integração da franquia a remover (integração desligada no wizard)' })
  @IsOptional() @IsArray() @IsString({ each: true })
  settingsRemover?: string[];
}
