import { IsArray, IsEmail, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CompanyListItemDto {
  @ApiProperty({ example: 'Aplicativo em tempo real' })
  @IsString()
  titulo: string;

  @ApiPropertyOptional({ description: 'Nome curto do ícone resolvido no app.' })
  @IsOptional()
  @IsString()
  icone?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descricao?: string | null;
}

export class UpsertCompanyProfileDto {
  @ApiPropertyOptional({ description: 'Omitido = perfil padrão da Matriz, válido para toda a rede.' })
  @IsOptional()
  @IsUUID()
  tenantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descricao?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  missao?: string;

  @ApiPropertyOptional({ type: [CompanyListItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CompanyListItemDto)
  tecnologiaItens?: CompanyListItemDto[];

  @ApiPropertyOptional({ type: [CompanyListItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CompanyListItemDto)
  segurancaItens?: CompanyListItemDto[];

  @ApiPropertyOptional({ type: [CompanyListItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CompanyListItemDto)
  certificacoes?: CompanyListItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  licenciamentoTexto?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  copyrightTexto?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contatoTelefone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contatoWhatsapp?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  contatoEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contatoWebsite?: string;
}
