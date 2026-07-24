import { IsString, IsOptional, IsEnum, IsObject } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { NivelHierarquico, NIVEIS_HIERARQUICOS, PermissoesCargo } from '../entities/admin-cargo.entity';

export class CreateAdminCargoDto {
  @ApiProperty() @IsString() nome: string;

  @ApiProperty({ required: false })
  @IsOptional() @IsString() descricao?: string;

  @ApiProperty({ enum: NIVEIS_HIERARQUICOS, required: false })
  @IsOptional() @IsEnum(NIVEIS_HIERARQUICOS) nivelHierarquico?: NivelHierarquico;

  @ApiProperty({ description: 'Mapa moduloId -> { habilitado, itens: { itemSlug: boolean } }' })
  @IsObject() permissoesPadrao: PermissoesCargo;

  @ApiProperty({ required: false })
  @IsOptional() @IsString() tenantId?: string;
}

export class UpdateAdminCargoDto extends CreateAdminCargoDto {}
