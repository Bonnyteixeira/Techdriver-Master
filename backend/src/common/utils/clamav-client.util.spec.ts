import { createServer, Server, Socket } from 'net';
import { scanBuffer, isClamAvConfigured } from './clamav-client.util';

// Achado real (pendência P4 — certificação nacional): testa o protocolo
// INSTREAM contra um servidor TCP fake que se comporta como o clamd real
// (lê os chunks length-prefixed até o chunk de tamanho 0, responde e fecha),
// em vez de mockar `net.Socket` — cobre o parsing de verdade do protocolo
// binário, não só a interface.
function startFakeClamd(responder: (received: Buffer) => string): Promise<{ server: Server; port: number }> {
  return new Promise((resolve) => {
    const server = createServer((socket: Socket) => {
      let received = Buffer.alloc(0);
      socket.on('data', (chunk) => {
        received = Buffer.concat([received, chunk]);
        // fim do stream = os últimos 4 bytes recebidos são um length-header zero
        if (received.length >= 4 && received.readUInt32BE(received.length - 4) === 0 && received.length > 13) {
          socket.end(responder(received));
        }
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({ server, port });
    });
  });
}

describe('scanBuffer (achado real — antivírus ausente no upload)', () => {
  const originalHost = process.env.CLAMAV_HOST;
  const originalPort = process.env.CLAMAV_PORT;
  let server: Server | undefined;

  afterEach(async () => {
    process.env.CLAMAV_HOST = originalHost;
    process.env.CLAMAV_PORT = originalPort;
    if (server) {
      await new Promise((r) => server!.close(r));
      server = undefined;
    }
  });

  it('reporta "unavailable" sem lançar quando CLAMAV_HOST não está configurada (fail-open)', async () => {
    delete process.env.CLAMAV_HOST;
    const result = await scanBuffer(Buffer.from('qualquer conteudo'));
    expect(result.status).toBe('unavailable');
    expect(isClamAvConfigured()).toBe(false);
  });

  it('reporta "clean" quando o clamd responde "stream: OK"', async () => {
    const fake = await startFakeClamd(() => 'stream: OK\0');
    server = fake.server;
    process.env.CLAMAV_HOST = '127.0.0.1';
    process.env.CLAMAV_PORT = String(fake.port);

    const result = await scanBuffer(Buffer.from('conteudo legitimo de um pdf'));
    expect(result.status).toBe('clean');
  });

  it('reporta "infected" com a assinatura quando o clamd encontra malware (ex.: EICAR)', async () => {
    const fake = await startFakeClamd(() => 'stream: Eicar-Signature FOUND\0');
    server = fake.server;
    process.env.CLAMAV_HOST = '127.0.0.1';
    process.env.CLAMAV_PORT = String(fake.port);

    const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
    const result = await scanBuffer(Buffer.from(eicar));
    expect(result.status).toBe('infected');
    expect(result.signature).toBe('Eicar-Signature');
  });

  it('reporta "unavailable" quando não consegue conectar ao clamd', async () => {
    process.env.CLAMAV_HOST = '127.0.0.1';
    process.env.CLAMAV_PORT = '1'; // porta privilegiada/inválida — conexão recusada
    const result = await scanBuffer(Buffer.from('teste'), 2000);
    expect(result.status).toBe('unavailable');
  });

  // Achado real (2026-11-16): um engasgo de 15 s sob carga recusava a foto de
  // perfil. Falha de comunicação ganha 1 nova tentativa; veredito não.
  it('falha de comunicação na 1ª tentativa e sucesso na 2ª → "clean" (nova tentativa)', async () => {
    let conexoes = 0;
    server = createServer((socket: Socket) => {
      conexoes++;
      if (conexoes === 1) { socket.destroy(); return; } // 1ª: derruba sem responder
      let received = Buffer.alloc(0);
      socket.on('data', (chunk) => {
        received = Buffer.concat([received, chunk]);
        if (received.length >= 4 && received.readUInt32BE(received.length - 4) === 0 && received.length > 13) socket.end('stream: OK\0');
      });
    });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const addr = server.address();
    process.env.CLAMAV_HOST = '127.0.0.1';
    process.env.CLAMAV_PORT = String(typeof addr === 'object' && addr ? addr.port : 0);

    const result = await scanBuffer(Buffer.from('foto de perfil'), 2000);
    expect(result.status).toBe('clean');
    expect(conexoes).toBe(2);
  });

  it('veredito "infected" NUNCA é repetido (uma conexão só)', async () => {
    let conexoes = 0;
    const fake = await startFakeClamd(() => { conexoes++; return 'stream: Eicar-Signature FOUND\0'; });
    server = fake.server;
    process.env.CLAMAV_HOST = '127.0.0.1';
    process.env.CLAMAV_PORT = String(fake.port);
    const result = await scanBuffer(Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR'));
    expect(result).toEqual({ status: 'infected', signature: 'Eicar-Signature' });
    expect(conexoes).toBe(1);
  });

  it('todas as tentativas falham → continua "unavailable" (fail-closed preservado para quem chama)', async () => {
    let conexoes = 0;
    server = createServer((socket: Socket) => { conexoes++; socket.destroy(); });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const addr = server.address();
    process.env.CLAMAV_HOST = '127.0.0.1';
    process.env.CLAMAV_PORT = String(typeof addr === 'object' && addr ? addr.port : 0);
    expect((await scanBuffer(Buffer.from('x'), 2000)).status).toBe('unavailable');
    expect(conexoes).toBe(2);
  });
});
