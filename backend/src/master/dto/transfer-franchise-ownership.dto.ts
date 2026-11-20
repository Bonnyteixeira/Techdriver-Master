import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { OnboardingAdminDto } from './create-franchise-onboarding.dto';

// Transferência de titularidade de uma franquia (Matriz → novo proprietário).
// Muda a EMPRESA titular (CNPJ/razão social/inscrições) e o RESPONSÁVEL legal;
// a operação em si (cidade, motoristas, corridas, financeiro, royalty, módulos)
// continua com a franquia — decisão de produto: o contrato de royalty/
// mensalidade é herdado como está e só muda depois, pela aba Royalty.
export class TransferNovoTitularDto {
  @ApiProperty({ example: 'Nova Mobilidade Catanduva Ltda' })
  @IsNotEmpty({ message: 'Razão social do novo proprietário é obrigatória' }) @IsString() @MaxLength(200)
  legalName: string;

  @ApiProperty({ example: '12.345.678/0001-90' })
  @IsNotEmpty({ message: 'CNPJ/documento do novo proprietário é obrigatório' }) @IsString() @MaxLength(30)
  document: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) stateRegistration?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) municipalRegistration?: string;

  @ApiProperty() @IsNotEmpty({ message: 'Nome do responsável legal é obrigatório' }) @IsString() @MaxLength(150)
  legalRepName: string;

  @ApiProperty() @IsNotEmpty({ message: 'CPF do responsável legal é obrigatório' }) @IsString() @MaxLength(20)
  legalRepCpf: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) legalRepRg?: string;

  @ApiProperty() @IsEmail({}, { message: 'E-mail do responsável legal inválido' })
  legalRepEmail: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) legalRepPhone?: string;
}

export class TransferFranchiseOwnershipDto {
  @ApiProperty({ type: TransferNovoTitularDto })
  @ValidateNested() @Type(() => TransferNovoTitularDto)
  novoTitular: TransferNovoTitularDto;

  // Administrador do novo proprietário — mesmo DTO (e mesma política de senha)
  // do onboarding da franquia.
  @ApiProperty({ type: OnboardingAdminDto })
  @ValidateNested() @Type(() => OnboardingAdminDto)
  admin: OnboardingAdminDto;

  @ApiPropertyOptional({ example: 'Venda da unidade conforme contrato de cessão de 19/11/2026' })
  @IsOptional() @IsString() @MaxLength(500)
  motivo?: string;
}
