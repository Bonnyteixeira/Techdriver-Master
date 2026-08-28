import { IsArray, IsEmail, IsEnum, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TenantType } from '../entities/tenant.entity';

export class CreateTenantDto {
  @ApiProperty({ example: 'Franquia Catanduva' })
  @IsNotEmpty()
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 'Franquia Catanduva LTDA' })
  @IsOptional()
  @IsString()
  legalName?: string;

  @ApiPropertyOptional({ enum: TenantType, default: TenantType.FRANQUIA })
  @IsOptional()
  @IsEnum(TenantType)
  tenantType?: TenantType;

  @ApiPropertyOptional({ example: '12.345.678/0001-90' })
  @IsOptional()
  @IsString()
  document?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  stateRegistration?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  municipalRegistration?: string;

  @ApiProperty({ example: 'contato@franquiacatanduva.com.br' })
  @IsEmail()
  @IsNotEmpty()
  contactEmail: string;

  @ApiPropertyOptional({ example: '(17) 3522-0000' })
  @IsOptional()
  @IsString()
  contactPhone?: string;

  // ─── Responsável legal ───
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  legalRepName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  legalRepCpf?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  legalRepRg?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  legalRepEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  legalRepPhone?: string;

  // ─── Endereço ───
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  zipCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  addressNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  addressComplement?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  neighborhood?: string;

  @ApiPropertyOptional({ example: 'Catanduva' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 'SP' })
  @IsOptional()
  @IsString()
  state?: string;

  // Código ISO do país (default 'BR' na entidade). Explícito no payload pra
  // não depender só do default do banco — a tela de Localização do app
  // agrupa as cidades disponíveis por este campo.
  @ApiPropertyOptional({ example: 'BR', default: 'BR' })
  @IsOptional()
  @IsString()
  country?: string;

  // ─── Módulos & Permissões (wizard etapa 8) ───
  @ApiPropertyOptional({ description: 'Mapa de módulos/itens liberados para esta franquia' })
  @IsOptional()
  @IsObject()
  enabledModules?: Record<string, { habilitado: boolean; itens: Record<string, boolean> }>;

  // Métodos de pagamento liberados pro passageiro nesta franquia (valores de
  // Corrida.PagamentoMetodo) — null/ausente = sem restrição.
  @ApiPropertyOptional({ description: 'Métodos de pagamento liberados pro passageiro (PIX/CARTAO_CREDITO/CARTAO_DEBITO/CARTEIRA_DIGITAL/DINHEIRO) — ausente = todos liberados', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  enabledPaymentMethods?: string[];

  // ─── White Label / branding ───
  @ApiPropertyOptional({ example: 'Driver Paulista' })
  @IsOptional()
  @IsString()
  appName?: string;

  @ApiPropertyOptional({ example: '#0055FF' })
  @IsOptional()
  @IsString()
  primaryColor?: string;

  @ApiPropertyOptional({ example: '#111111' })
  @IsOptional()
  @IsString()
  secondaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fontFamily?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  splashUrl?: string;
}
