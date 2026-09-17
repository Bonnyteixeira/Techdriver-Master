import { IsString, IsOptional, IsEnum, IsObject } from 'class-validator';
import { ApiProperty, PartialType, OmitType } from '@nestjs/swagger';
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

// Achado real (Auditoria Enterprise Platinum, Usuários Administrativos):
// `UpdateAdminCargoDto extends CreateAdminCargoDto` herdava `tenantId` como
// campo editável — PATCH /admin-cargos/:id com tenantId no corpo movia o
// cargo silenciosamente para outro tenant (mesma classe do achado já
// corrigido em UpdateContractDto). OmitType('tenantId') torna isso
// estruturalmente impossível, igual ao padrão já usado no resto do projeto.
export class UpdateAdminCargoDto extends PartialType(OmitType(CreateAdminCargoDto, ['tenantId'] as const)) {}
