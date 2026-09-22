import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateCashbackValoresDto } from './update-cashback-valores.dto';

// Fechamento pra produção (2026-09-22) — PATCH /marketing/cashbacks/:id/valores
// tipava o body como `dto: any`, sem nenhuma classe pro ValidationPipe global
// (whitelist/forbidNonWhitelisted) validar contra. Isso permitia que um
// cliente de API crua incluísse `vezesUtilizado` (campo que o sistema só
// incrementa atomicamente em MarketingService.aplicarCashbackSeElegivel,
// nunca setável pelo operador) no mesmo PATCH que edita valorGerado/
// valorUtilizado. Este spec fixa que só os dois campos legítimos passam.

async function erros(payload: Record<string, unknown>) {
  const dto = plainToInstance(UpdateCashbackValoresDto, payload);
  return validate(dto, { whitelist: true, forbidNonWhitelisted: true });
}

describe('UpdateCashbackValoresDto', () => {
  it('aceita um payload legítimo (só valorGerado/valorUtilizado)', async () => {
    expect(await erros({ valorGerado: 150.5, valorUtilizado: 42 })).toEqual([]);
  });

  it('rejeita vezesUtilizado forjado no body (campo só incrementado pelo sistema)', async () => {
    const errs = await erros({ valorGerado: 10, valorUtilizado: 2, vezesUtilizado: 999999 });
    expect(errs.some((e) => e.property === 'vezesUtilizado')).toBe(true);
  });

  it('rejeita tenantId forjado no body', async () => {
    const errs = await erros({ valorGerado: 10, valorUtilizado: 2, tenantId: 'outro-tenant' });
    expect(errs.some((e) => e.property === 'tenantId')).toBe(true);
  });

  it('rejeita valores negativos', async () => {
    const errs = await erros({ valorGerado: -1, valorUtilizado: 0 });
    expect(errs.some((e) => e.property === 'valorGerado')).toBe(true);
  });
});
