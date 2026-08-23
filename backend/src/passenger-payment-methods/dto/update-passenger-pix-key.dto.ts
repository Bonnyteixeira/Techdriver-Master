import { PartialType } from '@nestjs/swagger';
import { CreatePassengerPixKeyDto } from './create-passenger-pix-key.dto';

export class UpdatePassengerPixKeyDto extends PartialType(CreatePassengerPixKeyDto) {}
