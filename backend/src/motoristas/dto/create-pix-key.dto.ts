import { IsEnum, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PixKeyType } from '../entities/driver-pix-key.entity';

export class CreatePixKeyDto {
  @ApiProperty({ enum: PixKeyType }) @IsEnum(PixKeyType) keyType: PixKeyType;
  @ApiProperty() @IsString() @MinLength(3) keyValue: string;
}
