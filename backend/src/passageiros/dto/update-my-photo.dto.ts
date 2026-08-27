import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

// "Editar Perfil" (app passageiro) — espelha motoristas/dto/update-my-photo.dto.ts,
// mesmo validador (magic bytes reais + ClamAV + limite de 10MB, doc/SECURITY.md §15).
export class UpdateMyPhotoDto {
  @ApiProperty() @IsNotEmpty() @IsString() @IsSafeFileBase64() photoBase64: string;
}
