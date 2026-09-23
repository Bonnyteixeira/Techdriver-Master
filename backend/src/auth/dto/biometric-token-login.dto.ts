import { IsNotEmpty, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class BiometricTokenLoginDto {
  @ApiProperty({ description: 'Usuário dono da credencial biométrica guardada no aparelho' })
  @IsUUID()
  userId: string;

  @ApiProperty({ description: 'Identificador do aparelho — precisa ser o mesmo registrado ao ativar a biometria' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  deviceId: string;

  @ApiProperty({ description: 'Segredo de aparelho emitido em PATCH /auth/biometric/enable' })
  @IsString()
  @Length(32, 128)
  secret: string;
}
