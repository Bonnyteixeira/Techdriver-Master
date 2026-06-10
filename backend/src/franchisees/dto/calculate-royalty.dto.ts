import { IsNumber, Min } from 'class-validator';

export class CalculateRoyaltyDto {
  @IsNumber()
  @Min(0)
  faturamento: number;
}
