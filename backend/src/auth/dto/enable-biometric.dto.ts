import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class EnableBiometricDto {
  @ApiProperty({ description: 'Identificador estável do aparelho, gerado e persistido pelo app mobile' })
  @IsString()
  @IsNotEmpty()
  deviceId: string;
}
