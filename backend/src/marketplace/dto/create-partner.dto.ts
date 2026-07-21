import { IsString, IsEnum, IsEmail, IsOptional, IsArray } from 'class-validator';
import { BeneficioOferecido, PartnerCategory } from '../entities/marketplace-partner.entity';

export class CreatePartnerDto {
  @IsOptional() @IsString()
  tenantId?: string;

  @IsString()
  name: string;

  @IsEnum(PartnerCategory)
  category: PartnerCategory;

  @IsEmail()
  contactEmail: string;

  @IsOptional() @IsString()
  contactPhone?: string;

  @IsOptional() @IsString()
  description?: string;

  @IsOptional() @IsString()
  websiteUrl?: string;

  @IsOptional() @IsString()
  cnpj?: string;

  @IsOptional() @IsString()
  razaoSocial?: string;

  @IsOptional() @IsString()
  inscricaoEstadual?: string;

  @IsOptional() @IsString()
  responsavel?: string;

  @IsOptional() @IsString()
  ddd?: string;

  @IsOptional() @IsString()
  whatsapp?: string;

  @IsOptional() @IsString()
  cep?: string;

  @IsOptional() @IsString()
  endereco?: string;

  @IsOptional() @IsString()
  numero?: string;

  @IsOptional() @IsString()
  complemento?: string;

  @IsOptional() @IsString()
  bairro?: string;

  @IsOptional() @IsString()
  cidade?: string;

  @IsOptional() @IsString()
  estado?: string;

  @IsOptional() @IsArray()
  beneficios?: BeneficioOferecido[];
}
