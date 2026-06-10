import { IsEnum, IsOptional, IsString } from 'class-validator';
import { SupportedLanguage, SupportedCurrency } from '../entities/tenant-locale.entity';

export class UpsertLocaleDto {
  @IsOptional()
  @IsEnum(SupportedLanguage)
  language?: SupportedLanguage;

  @IsOptional()
  @IsEnum(SupportedCurrency)
  currency?: SupportedCurrency;

  @IsOptional()
  @IsString()
  timezone?: string;
}
