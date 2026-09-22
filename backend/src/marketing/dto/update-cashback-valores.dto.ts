import { IsNumber, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// Fechamento pra produção (2026-09-22) — achado real: PATCH
// /marketing/cashbacks/:id/valores tipava o body como `dto: any`. O
// ValidationPipe global (whitelist/forbidNonWhitelisted) só filtra campos
// contra uma CLASSE decorada — sem uma, nada era validado. O frontend só
// edita `valorGerado`/`valorUtilizado` (ajuste manual legítimo, ver
// modules/cupons/pages/cashback/index.tsx), mas uma chamada de API crua
// conseguia incluir `vezesUtilizado` no mesmo PATCH — campo que o sistema
// só incrementa atomicamente (MarketingService.aplicarCashbackSeElegivel,
// via repo.increment(), nunca por este endpoint) e nunca deveria ser
// setável direto pelo cliente. Esta DTO restringe o corpo exatamente aos
// dois campos que o produto realmente expõe.
export class UpdateCashbackValoresDto {
  @ApiProperty() @IsNumber() @Min(0) valorGerado: number;
  @ApiProperty() @IsNumber() @Min(0) valorUtilizado: number;
}
