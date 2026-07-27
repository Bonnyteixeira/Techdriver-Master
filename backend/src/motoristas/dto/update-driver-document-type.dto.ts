import { PartialType } from '@nestjs/swagger';
import { CreateDriverDocumentTypeDto } from './create-driver-document-type.dto';

export class UpdateDriverDocumentTypeDto extends PartialType(CreateDriverDocumentTypeDto) {}
