import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { LostItemDeliveryMethod } from '../entities/support-ticket.entity';

export class ChooseLostItemDeliveryDto {
  @ApiProperty({ enum: LostItemDeliveryMethod }) @IsEnum(LostItemDeliveryMethod) metodo: LostItemDeliveryMethod;
}
