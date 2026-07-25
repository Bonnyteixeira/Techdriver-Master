import { IsString, IsOptional, IsUUID, IsEnum, IsEmail, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountingUserStatus } from '../entities/accounting-user.entity';

export class CreateAccountingUserDto {
  @ApiProperty() @IsUUID() escritorioId: string;
  @ApiProperty() @IsString() @MaxLength(160) nome: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cargo?: string;
  @ApiProperty() @IsEmail() email: string;
  @ApiPropertyOptional() @IsOptional() @IsString() telefone?: string;
  @ApiPropertyOptional({ enum: AccountingUserStatus }) @IsOptional() @IsEnum(AccountingUserStatus) status?: AccountingUserStatus;
}

export class UpdateAccountingUserDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() escritorioId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) nome?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() cargo?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() telefone?: string;
  @ApiPropertyOptional({ enum: AccountingUserStatus }) @IsOptional() @IsEnum(AccountingUserStatus) status?: AccountingUserStatus;
}
