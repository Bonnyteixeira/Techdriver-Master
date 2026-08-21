import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// "Excluir Conta" (app motorista) — corpo do POST self-service. userId e
// tenantId nunca vêm daqui: sempre resolvidos pelo JWT (mesmo raciocínio de
// CreateComplaintDto/SupportDriverController).
export class CreateAccountDeletionRequestDto {
  @ApiProperty({ description: 'Id de um account_deletion_reasons ativo' })
  @IsUUID()
  reasonId: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comments?: string;
}
