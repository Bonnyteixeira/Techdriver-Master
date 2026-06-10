import { IsString, IsEnum, IsEmail, IsOptional } from 'class-validator';
import { PartnerCategory } from '../entities/marketplace-partner.entity';

export class CreatePartnerDto {
  @IsString()
  name: string;

  @IsEnum(PartnerCategory)
  category: PartnerCategory;

  @IsEmail()
  contactEmail: string;

  @IsOptional() @IsString()
  contactPhone?: string;

  @IsOptional() @IsString()
  description?: string;

  @IsOptional() @IsString()
  websiteUrl?: string;
}
