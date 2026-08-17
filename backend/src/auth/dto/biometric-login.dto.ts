import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class BiometricLoginDto {
  @ApiProperty({ description: 'Identificador do aparelho que está solicitando o login biométrico' })
  @IsString()
  @IsNotEmpty()
  deviceId: string;
}
