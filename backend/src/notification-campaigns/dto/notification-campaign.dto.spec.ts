import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateNotificationCampaignDto } from './notification-campaign.dto';
import { NotificationDestinatarioTipo, NotificationTipoEnvio } from '../entities/notification-campaign.entity';

// AUDITORIA ENTERPRISE — Central de Notificações (achado real, execução ao
// vivo contra a API): o campo `imagem` só tinha `@IsString()` — nenhuma
// validação de mime nem tamanho. Um SVG com <script> embutido era aceito
// (201) e servido de volta por GET /notification-campaigns/:id/imagem, rota
// PÚBLICA e sem autenticação, com Content-Type: image/svg+xml. Este spec
// fixa a validação endurecida (mesma lista de mimes que o frontend já
// restringe no upload — PNG/JPG/WEBP — e um teto de tamanho real).

const BASE = { titulo: 'T', mensagem: 'M', tipoEnvio: NotificationTipoEnvio.AGORA, destinatarioTipo: NotificationDestinatarioTipo.TODOS_USUARIOS };

// Assinaturas binárias mínimas e válidas de cada formato (usadas pela
// checagem de magic bytes — ver imagem-notificacao.validator.ts). Um base64
// qualquer tipo "AAAA" não passa mais, de propósito: é exatamente o gap de
// "polyglot" que a checagem de bytes reais fecha.
const PNG_VALIDO = 'data:image/png;base64,iVBORw0KGgo=';
const JPEG_VALIDO = 'data:image/jpeg;base64,/9j/AA==';
const WEBP_VALIDO = 'data:image/webp;base64,UklGRgAAAABXRUJQ';

async function erros(payload: Record<string, unknown>): Promise<string[]> {
  const dto = plainToInstance(CreateNotificationCampaignDto, payload);
  const errs = await validate(dto);
  return errs.flatMap((e) => Object.values(e.constraints ?? {}));
}

describe('CreateNotificationCampaignDto — validação de imagem (achado real)', () => {
  it('aceita PNG/JPG/WEBP com bytes reais válidos', async () => {
    expect(await erros({ ...BASE, imagem: PNG_VALIDO })).toEqual([]);
    expect(await erros({ ...BASE, imagem: JPEG_VALIDO })).toEqual([]);
    expect(await erros({ ...BASE, imagem: WEBP_VALIDO })).toEqual([]);
  });

  // AUDITORIA ENTERPRISE GOLD (achado real): o regex de formato sozinho só
  // valida o RÓTULO da data URI — um payload rotulado "image/png" mas com
  // bytes de JavaScript puro (nunca foi um PNG de verdade) passava. Provado
  // ao vivo contra a API antes desta correção. A checagem de assinatura
  // binária fecha esse gap de "polyglot".
  it('rejeita conteúdo rotulado como PNG mas com bytes que não são um PNG de verdade (polyglot)', async () => {
    const jsFalsoPng = 'data:image/png;base64,' + Buffer.from('alert(document.domain)').toString('base64');
    const falhas = await erros({ ...BASE, imagem: jsFalsoPng });
    expect(falhas.length).toBeGreaterThan(0);
  });

  it('aceita ausência de imagem (campo opcional)', async () => {
    expect(await erros({ ...BASE })).toEqual([]);
  });

  it('rejeita SVG com script embutido — o caso real explorado na auditoria', async () => {
    const svgMalicioso = 'data:image/svg+xml;base64,' + Buffer.from('<svg onload="alert(1)"><script>alert(document.domain)</script></svg>').toString('base64');
    const falhas = await erros({ ...BASE, imagem: svgMalicioso });
    expect(falhas.length).toBeGreaterThan(0);
  });

  it.each([
    'data:text/html;base64,AAAA',
    'data:application/javascript;base64,AAAA',
    'javascript:alert(1)',
    'not-a-data-uri',
    '<script>alert(1)</script>',
  ])('rejeita mime/formato não permitido: %s', async (v) => {
    const falhas = await erros({ ...BASE, imagem: v });
    expect(falhas.length).toBeGreaterThan(0);
  });

  it('rejeita payload de imagem acima do teto de tamanho (~4,5MB)', async () => {
    // prefixo com assinatura PNG real + preenchimento — testa o teto de
    // tamanho isoladamente, não a checagem de bytes (que já tem teste próprio acima).
    const prefixoPngB64 = 'iVBORw0KGgo';
    const enorme = 'data:image/png;base64,' + prefixoPngB64 + 'A'.repeat(6_000_001 - prefixoPngB64.length);
    const falhas = await erros({ ...BASE, imagem: enorme });
    expect(falhas.length).toBeGreaterThan(0);
  });

  it('aceita payload exatamente no teto de tamanho (bytes reais de PNG + preenchimento)', async () => {
    const prefixoPngB64 = 'iVBORw0KGgo';
    const restante = 6_000_000 - 'data:image/png;base64,'.length - prefixoPngB64.length;
    const noLimite = 'data:image/png;base64,' + prefixoPngB64 + 'A'.repeat(restante);
    expect(await erros({ ...BASE, imagem: noLimite })).toEqual([]);
  });
});

// AUDITORIA ENTERPRISE — achado real: urlDestino aceitava qualquer string,
// incluindo 'javascript:'/'data:'. Nada no painel hoje renderiza este campo
// como link (só o payload do FCM, para o app mobile ainda não lançado), mas
// gravar o dado malicioso agora o deixa pronto pra explorar assim que essa
// integração existir.
describe('CreateNotificationCampaignDto — validação de urlDestino (deep link)', () => {
  it('aceita http/https', async () => {
    expect(await erros({ ...BASE, urlDestino: 'https://app.techdriver.com.br/promo' })).toEqual([]);
    expect(await erros({ ...BASE, urlDestino: 'http://exemplo.com' })).toEqual([]);
  });

  it('aceita ausência de urlDestino (campo opcional)', async () => {
    expect(await erros({ ...BASE })).toEqual([]);
  });

  it.each(['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'file:///etc/passwd', 'ftp://x.com', 'not a url'])(
    'rejeita esquema não permitido: %s', async (v) => {
      const falhas = await erros({ ...BASE, urlDestino: v });
      expect(falhas.length).toBeGreaterThan(0);
    });
});
