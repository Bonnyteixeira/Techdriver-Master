import { Socket } from 'net';
import { Logger } from '@nestjs/common';

// Pendência P4 (certificação nacional — Upload Seguro): a validação de
// upload cobria MIME/extensão/tamanho via magic bytes (safe-file-base64.
// validator.ts), mas nenhum scanner de malware real — um PDF/JPG/PNG com
// payload malicioso embutido (não um executável disfarçado, que o magic
// bytes já barra, mas algo como um exploit de parser de PDF) passava sem
// nenhuma checagem de conteúdo. Cliente mínimo do protocolo INSTREAM do
// clamd (documentado em https://docs.clamav.net/manual/Usage/Scanning.html)
// via TCP puro — sem dependência nova, só `net` do Node.
const logger = new Logger('ClamAvClient');
let avisouIndisponivel = false;

export interface ClamAvScanResult {
  status: 'clean' | 'infected' | 'unavailable';
  signature?: string;
}

export function isClamAvConfigured(): boolean {
  return Boolean(process.env.CLAMAV_HOST);
}

// Uma falha de COMUNICAÇÃO com o clamd (timeout, conexão recusada/caída,
// resposta truncada) ganha mais uma tentativa antes de virar 'unavailable'.
// Achado real (2026-11-16): sob pico de carga na máquina uma varredura passou
// dos 15 s e a foto de perfil foi recusada, embora o clamd respondesse em
// ~100 ms segundos depois. Veredito do clamd ('clean'/'infected') nunca é
// repetido, e se todas as tentativas falharem quem chama continua recusando
// o arquivo (fail-closed inalterado).
const TENTATIVAS_PADRAO = 2;
const ESPERA_ENTRE_TENTATIVAS_MS = 500;

export async function scanBuffer(
  buffer: Buffer, timeoutMs = 15000, tentativas = TENTATIVAS_PADRAO,
): Promise<ClamAvScanResult> {
  const host = process.env.CLAMAV_HOST;
  const port = Number(process.env.CLAMAV_PORT || 3310);

  if (!host) {
    if (!avisouIndisponivel) {
      avisouIndisponivel = true;
      logger.warn('CLAMAV_HOST não configurada — scan de antivírus em upload está DESLIGADO. Configure antes de operar com usuários reais.');
    }
    return { status: 'unavailable' };
  }

  let resultado: ClamAvScanResult = { status: 'unavailable' };
  for (let tentativa = 1; tentativa <= Math.max(1, tentativas); tentativa++) {
    resultado = await escanearUmaVez(buffer, host, port, timeoutMs);
    if (resultado.status !== 'unavailable') return resultado;
    if (tentativa < tentativas) {
      logger.warn(`clamd indisponível na tentativa ${tentativa}/${tentativas} — tentando de novo.`);
      await new Promise((r) => setTimeout(r, ESPERA_ENTRE_TENTATIVAS_MS));
    }
  }
  return resultado;
}

function escanearUmaVez(buffer: Buffer, host: string, port: number, timeoutMs: number): Promise<ClamAvScanResult> {
  return new Promise((resolve) => {
    const socket = new Socket();
    let resposta = Buffer.alloc(0);
    let resolvido = false;

    const finalizar = (result: ClamAvScanResult) => {
      if (resolvido) return;
      resolvido = true;
      socket.destroy();
      resolve(result);
    };

    socket.setTimeout(timeoutMs);
    socket.on('timeout', () => {
      logger.error(`Timeout ao conectar/escanear via clamd (${host}:${port}).`);
      finalizar({ status: 'unavailable' });
    });
    socket.on('error', (err) => {
      logger.error(`Falha ao contatar o clamd (${host}:${port}): ${err.message}`);
      finalizar({ status: 'unavailable' });
    });
    socket.on('data', (chunk) => {
      resposta = Buffer.concat([resposta, chunk]);
    });
    socket.on('close', () => {
      if (resolvido) return;
      const texto = resposta.toString('utf8');
      if (/\bFOUND\s*\0?$/.test(texto)) {
        const match = texto.match(/stream:\s*(.+?)\s+FOUND/);
        finalizar({ status: 'infected', signature: match?.[1] });
      } else if (/\bOK\s*\0?$/.test(texto)) {
        finalizar({ status: 'clean' });
      } else {
        logger.error(`Resposta inesperada do clamd: "${texto}"`);
        finalizar({ status: 'unavailable' });
      }
    });

    socket.connect(port, host, () => {
      socket.write('zINSTREAM\0');
      const CHUNK_SIZE = 8192;
      for (let offset = 0; offset < buffer.length; offset += CHUNK_SIZE) {
        const slice = buffer.subarray(offset, offset + CHUNK_SIZE);
        const sizeHeader = Buffer.alloc(4);
        sizeHeader.writeUInt32BE(slice.length, 0);
        socket.write(sizeHeader);
        socket.write(slice);
      }
      const zeroChunk = Buffer.alloc(4); // tamanho 0 = fim do stream
      socket.write(zeroChunk);
    });
  });
}
