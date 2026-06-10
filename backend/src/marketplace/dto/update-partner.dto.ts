import { IsString, IsEnum, IsEmail, IsOptional } from 'class-validator';
import { PartnerCategory, PartnerStatus } from '../entities/marketplace-partner.entity';

export class UpdatePartnerDto {
  @IsOptional() @IsString()
  name?: string;

  @IsOptional() @IsEnum(PartnerCategory)
  category?: PartnerCategory;

  @IsOptional() @IsEmail()
  contactEmail?: string;

  @IsOptional() @IsString()
  contactPhone?: string;

  @IsOptional() @IsString()
  description?: string;

  @IsOptional() @IsString()
  websiteUrl?: string;

  @IsOptional() @IsEnum(PartnerStatus)
  status?: PartnerStatus;
}
