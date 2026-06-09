import { PartialType } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CreateMotoristaDto } from './create-motorista.dto';

export class UpdateMotoristaDto extends PartialType(CreateMotoristaDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  profilePhotoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cnhFrontUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cnhBackUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  addressProofUrl?: string;
}
