import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class DynamicPricingDto {
  @IsNumber() @Min(0)
  demandCount: number;

  @IsNumber() @Min(0)
  supplyCount: number;

  @IsOptional() @IsString()
  cityId?: string;

  @IsOptional() @IsNumber() @Min(1)
  maxMultiplier?: number;

  @IsOptional() @IsNumber() @Min(1)
  activationThreshold?: number;
}
