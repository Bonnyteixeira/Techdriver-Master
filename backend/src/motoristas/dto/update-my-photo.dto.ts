import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IsSafeFileBase64 } from '../../common/validators/safe-file-base64.validator';

// "Editar Perfil" (app motorista) — mesmo validador já usado por documentos/
// selfie do autocadastro (magic bytes reais + ClamAV + limite de 10MB,
// doc/SECURITY.md §15). Não recria upload nenhum: é o mesmo padrão
// data-URI-base64-na-coluna já usado por profilePhotoUrl desde o wizard.
export class UpdateMyPhotoDto {
  @ApiProperty() @IsNotEmpty() @IsString() @IsSafeFileBase64() photoBase64: string;
}
