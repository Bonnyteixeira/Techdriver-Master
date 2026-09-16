import { IsArray, IsEmail, IsEnum, IsNotEmpty, IsObject, IsOptional, IsString, Matches, MaxLength, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TenantType } from '../entities/tenant.entity';

// Auditoria Minha Marca — MM-04: os campos de branding (cores/appName/fonte)
// caem nas MESMAS colunas de `tenants` que `PATCH /branding` valida como hex /
// fonte homologada. Aqui (wizard de onboarding e updateTenant) eles eram
// `@IsString()` puro — validação inconsistente. Espelha update-branding.dto.
const HEX_COLOR = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;
const SAFE_ASSET_URL = /^(https?:\/\/[^\s]+|data:image\/(png|jpe?g|webp|svg\+xml);base64,[A-Za-z0-9+/=]+|\/[^\s]*)$/i;
const FONTES_HOMOLOGADAS = ['Inter', 'Roboto', 'Poppins', 'Nunito', 'Lato'];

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
  @MaxLength(60)
  appName?: string;

  @ApiPropertyOptional({ example: '#0055FF' })
  @IsOptional()
  @Matches(HEX_COLOR, { message: 'primaryColor deve ser uma cor hexadecimal válida' })
  primaryColor?: string;

  @ApiPropertyOptional({ example: '#111111' })
  @IsOptional()
  @Matches(HEX_COLOR, { message: 'secondaryColor deve ser uma cor hexadecimal válida' })
  secondaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(HEX_COLOR, { message: 'accentColor deve ser uma cor hexadecimal válida' })
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(FONTES_HOMOLOGADAS, { message: 'fontFamily deve ser uma fonte homologada' })
  fontFamily?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @Matches(SAFE_ASSET_URL, { message: 'logoUrl deve ser uma URL http(s), data:image ou caminho relativo válido' })
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @Matches(SAFE_ASSET_URL, { message: 'iconUrl deve ser uma URL http(s), data:image ou caminho relativo válido' })
  iconUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @Matches(SAFE_ASSET_URL, { message: 'splashUrl deve ser uma URL http(s), data:image ou caminho relativo válido' })
  splashUrl?: string;

  // Indique e Ganhe — Franquia→Franquia: código de outra franquia que indicou
  // esta. Campo transiente (não é coluna de `tenants`) — TenantsService.create()
  // resolve o indicador a partir dele e só grava referredByTenantId (nunca o
  // texto do código em si).
  @ApiPropertyOptional({ example: 'MATRIZSP01', description: 'Código de indicação de outra franquia (Indique e Ganhe)' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  codigoIndicacao?: string;
}
