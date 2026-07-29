import { IsString, IsNumber, IsPositive, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateWithdrawalRequestDto {
  @ApiProperty()
  @IsString()
  driverId: string;

  @ApiProperty()
  @IsNumber()
  @IsPositive()
  amount: number;

  @ApiPropertyOptional({ description: 'Se omitido, usa a chave Pix já cadastrada na carteira do motorista' })
  @IsOptional()
  @IsString()
  pixKey?: string;
}
