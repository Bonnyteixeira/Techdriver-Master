import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateBrandingDto } from './update-branding.dto';

// Auditoria Minha Marca — MM-03: `appName`/`logoUrl`/`fontFamily` eram
// `@IsString()` puro (aceitavam `<script>`, `javascript:`, CSS injection,
// strings gigantes). Este spec fixa a validação endurecida.

async function erros(payload: Record<string, unknown>): Promise<string[]> {
  const dto = plainToInstance(UpdateBrandingDto, payload);
  const errs = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  return errs.flatMap((e) => Object.values(e.constraints ?? {}));
}

describe('UpdateBrandingDto — validação de branding', () => {
  it('aceita um payload de branding válido', async () => {
    expect(await erros({
      appName: 'Move SP', logoUrl: 'https://cdn.x.com/l.png', iconUrl: '/assets/icon.png',
      splashUrl: 'data:image/png;base64,AAAA', primaryColor: '#0055FF', secondaryColor: '#111',
      accentColor: '#FF6600', fontFamily: 'Roboto',
    })).toEqual([]);
  });

  describe('cores', () => {
    it.each(['javascript:alert(1)', '<script>', 'red', 'rgb(0,0,0)', '#12345', '#GGGGGG', ''])(
      'rejeita primaryColor inválida: %s', async (v) => {
        expect(await erros({ primaryColor: v })).toContain('primaryColor deve ser uma cor hexadecimal válida');
      });
    it('aceita hex de 3 e 6 dígitos', async () => {
      expect(await erros({ primaryColor: '#abc' })).toEqual([]);
      expect(await erros({ secondaryColor: '#AABBCC' })).toEqual([]);
    });
  });

  describe('URLs de asset', () => {
    it.each(['javascript:alert(1)', 'data:text/html,<script>', 'file:///etc/passwd', 'ftp://x/y', 'not a url'])(
      'rejeita logoUrl perigosa: %s', async (v) => {
        expect((await erros({ logoUrl: v })).join(' ')).toMatch(/logoUrl deve ser uma URL/);
      });
    it.each(['https://cdn.x.com/logo.png', 'http://x/y.png', '/uploads/logo.svg', 'data:image/svg+xml;base64,PHN2Zz4='])(
      'aceita %s', async (v) => {
        expect(await erros({ logoUrl: v })).toEqual([]);
      });
    it('rejeita URL absurdamente longa', async () => {
      expect((await erros({ logoUrl: 'https://x.com/' + 'a'.repeat(3000) })).join(' ')).toMatch(/2048/);
    });
  });

  describe('appName', () => {
    it('rejeita acima de 60 caracteres', async () => {
      expect((await erros({ appName: 'a'.repeat(61) })).join(' ')).toMatch(/60/);
    });
    it('aceita string com <, > (o backend não renderiza como HTML; escape é do consumidor) mas dentro do limite', async () => {
      // não bloqueamos caracteres — o risco de XSS é do consumidor renderizar
      // sem escape; o que o DTO garante é limite de tamanho.
      expect(await erros({ appName: '<b>Move</b>' })).toEqual([]);
    });
  });

  describe('fontFamily', () => {
    it.each(['Comic Sans; } body{display:none}', 'Arial', 'Times New Roman', ''])(
      'rejeita fonte não homologada: %s', async (v) => {
        expect((await erros({ fontFamily: v })).join(' ')).toMatch(/homologada/);
      });
    it.each(['Inter', 'Roboto', 'Poppins', 'Nunito', 'Lato'])('aceita fonte homologada: %s', async (v) => {
      expect(await erros({ fontFamily: v })).toEqual([]);
    });
  });

  it('rejeita campo fora do DTO (ex.: tenantId no body) via forbidNonWhitelisted', async () => {
    const dto = plainToInstance(UpdateBrandingDto, { tenantId: 'outro', primaryColor: '#000' } as any);
    const errs = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errs.some((e) => e.property === 'tenantId')).toBe(true);
  });
});
