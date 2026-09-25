import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Opcional: o painel manda o refresh só no cookie HttpOnly (auth/session-cookies.ts).
export class RefreshDto {
  @ApiProperty({ required: false, description: 'App mobile. O painel usa o cookie HttpOnly.' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  refreshToken?: string;
}
