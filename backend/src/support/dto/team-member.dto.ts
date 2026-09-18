import { IsBoolean, IsEnum, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { SupportArea } from '../entities/support-team-member.entity';

export class UpsertTeamMemberDto {
  @ApiProperty() @IsUUID() funcionarioId: string;
  @ApiProperty({ enum: SupportArea }) @IsEnum(SupportArea) area: SupportArea;
  @ApiProperty() @IsBoolean() disponivel: boolean;
}
