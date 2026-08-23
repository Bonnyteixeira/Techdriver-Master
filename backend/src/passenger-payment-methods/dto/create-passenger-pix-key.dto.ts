import { IsEnum, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PixKeyType } from '../../security/entities/passenger-pix-key.entity';

export class CreatePassengerPixKeyDto {
  @ApiProperty({ enum: PixKeyType }) @IsEnum(PixKeyType) keyType: PixKeyType;
  @ApiProperty() @IsString() @MinLength(3) keyValue: string;
}
