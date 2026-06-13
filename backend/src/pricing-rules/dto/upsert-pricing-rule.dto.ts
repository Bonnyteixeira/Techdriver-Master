import { IsNumber, IsOptional, IsBoolean, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpsertPricingRuleDto {
  @ApiProperty({ description: 'Tarifa base (bandeirada)', example: 3.50 })
  @IsNumber()
  @Min(0)
  baseFare: number;

  @ApiProperty({ description: 'Preço por km rodado', example: 1.80 })
  @IsNumber()
  @Min(0)
  pricePerKm: number;

  @ApiProperty({ description: 'Preço por minuto de corrida', example: 0.25 })
  @IsNumber()
  @Min(0)
  pricePerMinute: number;

  @ApiProperty({ description: 'Tarifa mínima da corrida', example: 6.00 })
  @IsNumber()
  @Min(0)
  minimumFare: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
