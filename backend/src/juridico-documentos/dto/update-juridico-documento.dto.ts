import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateJuridicoDocumentoDto } from './create-juridico-documento.dto';

export class UpdateJuridicoDocumentoDto extends PartialType(
  OmitType(CreateJuridicoDocumentoDto, ['tenantId', 'tipo'] as const),
) {}
