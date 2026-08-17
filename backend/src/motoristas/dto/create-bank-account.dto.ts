import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BankAccountType } from '../entities/driver-bank-account.entity';

export class CreateBankAccountDto {
  @ApiPropertyOptional() @IsOptional() @IsString() bankCode?: string;
  @ApiProperty() @IsString() @MinLength(2) bankName: string;
  @ApiProperty({ enum: BankAccountType }) @IsEnum(BankAccountType) accountType: BankAccountType;
  @ApiProperty() @IsString() @MinLength(1) agency: string;
  @ApiProperty() @IsString() @MinLength(1) account: string;
  @ApiPropertyOptional() @IsOptional() @IsString() accountDigit?: string;
  @ApiProperty() @IsString() @MinLength(2) holderName: string;
  @ApiProperty() @IsString() @MinLength(11) holderCpf: string;
}
