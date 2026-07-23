import { IsEnum, IsNumber, IsBoolean, IsOptional, IsString, IsDateString, Min, Max } from 'class-validator';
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
  @IsNumber()
  @Min(0)
  setupFee?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyFee?: number;

  @IsOptional()
  @IsString()
  contractTerm?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  renewalDate?: string;

  @IsOptional()
  @IsBoolean()
  autoRenew?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
