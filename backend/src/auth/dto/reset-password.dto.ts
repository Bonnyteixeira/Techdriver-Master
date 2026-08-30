import { IsNotEmpty, IsString, MinLength, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// TD-M04 (Remediação Go-Live): antes, POST /auth/reset-password recebia um
// objeto inline (sem DTO) — o ValidationPipe global não validava NADA e o
// service só checava `!newPassword`. Um usuário com link de reset definia a
// senha "a". Política unificada com CreateUserDto: mínimo 12 + complexidade.
export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiProperty({ minLength: 12 })
  @IsString()
  @MinLength(12, { message: 'Nova senha deve ter no mínimo 12 caracteres' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, {
    message: 'Nova senha deve conter maiúscula, minúscula, número e símbolo',
  })
  newPassword: string;
}
