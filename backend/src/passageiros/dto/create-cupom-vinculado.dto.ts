import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateCupomVinculadoDto {
  @ApiProperty()
  @IsUUID()
  passageiroId: string;

  @ApiProperty()
  @IsUUID()
  cupomId: string;
}
