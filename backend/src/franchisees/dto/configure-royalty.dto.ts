import { IsEnum, IsNumber, IsBoolean, IsOptional, Min, Max } from 'class-validator';
import { RoyaltyType } from '../entities/franchisee-royalty.entity';

export class ConfigureRoyaltyDto {
  @IsEnum(RoyaltyType)
  royaltyType: RoyaltyType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  percentual?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  fixedAmount?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
