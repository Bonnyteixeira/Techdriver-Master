import { IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, IsObject, MinLength, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '../../roles/roles.enum';

export class CreateUserDto {
  @ApiProperty({ example: 'João Silva' })
  @IsNotEmpty({ message: 'Nome é obrigatório' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'joao@techdriver.com.br' })
  @IsEmail({}, { message: 'E-mail inválido' })
  @IsNotEmpty()
  email: string;

  @ApiPropertyOptional({ example: '(17) 99999-9999' })
  @IsOptional()
  @IsString()
  phone?: string;

  // P7 (hardening): doc/SECURITY.md §6 exige mínimo de 12 caracteres — o DTO
  // ficava em 8, achado real da auditoria (política de senha abaixo do exigido).
  @ApiProperty({ example: 'MinhaS3nh@ForteDeVerdade', minLength: 12 })
  @IsNotEmpty({ message: 'Senha é obrigatória' })
  @MinLength(12, { message: 'Senha deve ter no mínimo 12 caracteres' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, {
    message: 'Senha deve conter: maiúscula, minúscula, número e símbolo',
  })
  password: string;

  @ApiPropertyOptional({ enum: Role, default: Role.TENANT_ADMIN })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({ example: 'uuid-do-tenant' })
  @IsOptional()
  @IsString()
  tenantId?: string;

  @ApiPropertyOptional({ description: 'Cargo administrativo da franquia — permissões carregadas dele no cadastro' })
  @IsOptional()
  @IsString()
  cargoId?: string;

  @ApiPropertyOptional({ description: 'Snapshot editável de permissões (mapa moduloId -> { habilitado, itens })' })
  @IsOptional()
  @IsObject()
  permissoes?: Record<string, { habilitado: boolean; itens: Record<string, boolean> }>;

  @ApiPropertyOptional({ description: 'Envia e-mail de boas-vindas com as credenciais de acesso para o e-mail cadastrado (ex.: administrador de franquia recém-criado)' })
  @IsOptional()
  sendWelcomeEmail?: boolean;
}
