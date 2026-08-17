import { IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdatePixKeyDto {
  @ApiProperty() @IsString() @MinLength(3) pixKey: string;
}
