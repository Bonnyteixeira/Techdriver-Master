import { IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ArticleFeedbackDto {
  @ApiProperty({ description: 'true = "sim, ajudou"; false = "não ajudou"' })
  @IsBoolean()
  util: boolean;
}
