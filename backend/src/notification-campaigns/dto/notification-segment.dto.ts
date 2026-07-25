import { IsString, IsOptional, ValidateNested, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CriteriosSegmentacaoDto } from './criterios-segmentacao.dto';

export class CreateNotificationSegmentDto {
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
  @ApiProperty({ type: CriteriosSegmentacaoDto }) @ValidateNested() @Type(() => CriteriosSegmentacaoDto) criterios: CriteriosSegmentacaoDto;
}
