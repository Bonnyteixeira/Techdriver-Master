// Auditoria de segurança (grupo Integrações/Público/Infra) — achado real:
// nome (motorista/passageiro, digitado livremente no cadastro) e
// origem/destino (endereço de corrida, texto livre do passageiro) eram
// interpolados direto no HTML do e-mail sem nenhum escape. Um motorista/
// passageiro malicioso cadastrando `<img src=x onerror=...>` como nome, ou
// solicitando uma corrida com endereço contendo markup, injetava HTML no
// e-mail transacional entregue a OUTRA pessoa (ex.: corridaFinalizada manda
// origem/destino escolhidos pelo passageiro para a caixa de entrada do
// motorista) — vetor real de phishing/spoofing de conteúdo dentro de um
// canal de comunicação confiável da plataforma. Aplicado só nos campos que
// são texto livre controlado pelo usuário (nome/origem/destino/motivo/
// nomeAdmin/nomeFranquia) — senha/código/protocolo/URLs são gerados pelo
// próprio sistema, nunca pelo usuário final.
function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const base = (content: string) => `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>TechDriver</title>
  <style>
    body  { margin:0; padding:0; background:#0f0f0f; font-family:'Segoe UI',Arial,sans-serif; color:#e5e7eb; }
    .wrap { max-width:600px; margin:0 auto; padding:32px 16px; }
    .card { background:#1a1a1a; border-radius:16px; border:1px solid #262626; overflow:hidden; }
    .hdr  { background:#0055FF; padding:32px 40px; text-align:center; }
    .hdr img{ height:36px; margin-bottom:8px; display:block; margin-left:auto; margin-right:auto; }
    .hdr h1 { margin:0; font-size:22px; color:#ffffff; font-weight:700; letter-spacing:-0.5px; }
    .body { padding:36px 40px; }
    .body p { margin:0 0 16px; font-size:15px; line-height:1.6; color:#d1d5db; }
    .body .hi{ font-size:18px; font-weight:600; color:#ffffff; margin-bottom:12px; }
    .kpi  { background:#111; border:1px solid #333; border-radius:12px; padding:20px 24px; margin:24px 0; }
    .kpi .label{ font-size:12px; color:#6b7280; text-transform:uppercase; letter-spacing:.08em; margin-bottom:4px; }
    .kpi .value{ font-size:28px; font-weight:700; color:#0055FF; }
    .btn  { display:inline-block; margin-top:24px; background:#0055FF; color:#fff; padding:14px 32px;
            border-radius:10px; font-weight:700; font-size:15px; text-decoration:none; }
    .ftr  { padding:24px 40px; border-top:1px solid #262626; text-align:center; }
    .ftr p{ margin:0; font-size:12px; color:#4b5563; line-height:1.6; }
    .badge{ display:inline-block; padding:6px 14px; border-radius:999px; font-size:13px; font-weight:600; }
    .green{ background:#064e3b; color:#34d399; }
    .blue { background:#1e3a8a; color:#93c5fd; }
    .yellow{background:#78350f; color:#fcd34d; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="hdr">
        <h1>Tech<span style="color:#93c5fd">Driver</span></h1>
      </div>
      ${content}
      <div class="ftr">
        <p>TechDriver Plataforma de Mobilidade Urbana<br/>
        Este é um e-mail automático. Não responda a esta mensagem.</p>
      </div>
    </div>
  </div>
</body>
</html>`;

/* ─── Motorista aprovado ──────────────────────────────────── */
export function templateMotoristaAprovado(nome: string): string {
  return base(`
    <div class="body">
      <p class="hi">Olá, ${escapeHtml(nome)}!</p>
      <p>Temos uma ótima notícia para você.</p>
      <p>Seu cadastro como motorista na plataforma TechDriver foi <strong style="color:#34d399">aprovado</strong>!
         A partir de agora você já pode receber corridas e começar a faturar.</p>
      <div class="kpi">
        <div class="label">Status da conta</div>
        <span class="badge green">APROVADO</span>
      </div>
      <p>Acesse o aplicativo, faça login e coloque-se online para começar a receber solicitações de corrida.</p>
      <p><strong>Dicas para sua primeira semana:</strong></p>
      <ul style="color:#d1d5db;font-size:15px;line-height:1.8;padding-left:20px;">
        <li>Mantenha seu perfil e documentos sempre atualizados</li>
        <li>Avalie cada passageiro para construir sua reputação</li>
        <li>Fique atento às zonas de alta demanda no mapa</li>
      </ul>
      <p>Qualquer dúvida entre em contato com nosso suporte.</p>
      <p>Boas corridas!</p>
    </div>`);
}

/* ─── Corrida finalizada ─────────────────────────────────── */
export function templateCorridaFinalizada(
  nome: string,
  valor: number,
  origem: string,
  destino: string,
  data: Date,
): string {
  const dataFmt = data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  const horaFmt = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const comissao = (valor * 0.2).toFixed(2);
  const repasse  = (valor * 0.8).toFixed(2);

  return base(`
    <div class="body">
      <p class="hi">Olá, ${escapeHtml(nome)}!</p>
      <p>Sua corrida foi concluída com sucesso. Aqui está o resumo:</p>

      <div class="kpi">
        <div class="label">Valor total da corrida</div>
        <div class="value">R$ ${valor.toFixed(2)}</div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Origem</td>
          <td style="padding:8px 0;color:#e5e7eb;font-size:13px;text-align:right;">${escapeHtml(origem)}</td>
        </tr>
        <tr style="border-top:1px solid #262626;">
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Destino</td>
          <td style="padding:8px 0;color:#e5e7eb;font-size:13px;text-align:right;">${escapeHtml(destino)}</td>
        </tr>
        <tr style="border-top:1px solid #262626;">
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Data / Hora</td>
          <td style="padding:8px 0;color:#e5e7eb;font-size:13px;text-align:right;">${dataFmt} às ${horaFmt}</td>
        </tr>
        <tr style="border-top:1px solid #262626;">
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Comissão TechDriver (20%)</td>
          <td style="padding:8px 0;color:#f87171;font-size:13px;text-align:right;">- R$ ${comissao}</td>
        </tr>
        <tr style="border-top:1px solid #262626;">
          <td style="padding:8px 0;color:#6b7280;font-size:13px;font-weight:600;">Seu repasse (80%)</td>
          <td style="padding:8px 0;color:#34d399;font-size:15px;font-weight:700;text-align:right;">R$ ${repasse}</td>
        </tr>
      </table>

      <p style="font-size:13px;color:#6b7280;">O valor será processado de acordo com o ciclo de repasse da sua operação.</p>
    </div>`);
}

/* ─── Recibo da corrida (passageiro — P1-08 / RN-069) ────── */
export interface ReciboEmail {
  codigo: string;
  finalizadoAt: Date | null;
  origemEndereco: string;
  destinoEndereco: string;
  paradas: string[];
  distanciaKm: number | null;
  duracaoMinutos: number | null;
  categoriaNome: string | null;
  passageiroNome: string | null;
  motoristaNome: string | null;
  veiculo: { descricao: string; placa: string } | null;
  pagamentoMetodo: string | null;
  itens: { descricao: string; valor: number }[];
  total: number;
}

const PAGAMENTO_LABEL: Record<string, string> = {
  PIX: 'Pix', CARTAO_CREDITO: 'Cartão de crédito', CARTAO_DEBITO: 'Cartão de débito',
  CARTEIRA_DIGITAL: 'Carteira digital', DINHEIRO: 'Dinheiro',
};
const brl = (v: number) => `${v < 0 ? '- ' : ''}R$ ${Math.abs(v).toFixed(2).replace('.', ',')}`;

export function templateReciboCorrida(r: ReciboEmail): string {
  const data = r.finalizadoAt ?? new Date();
  const dataFmt = data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  const horaFmt = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const linha = (rotulo: string, valor: string, cor = '#e5e7eb') => `
        <tr style="border-top:1px solid #262626;">
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">${rotulo}</td>
          <td style="padding:8px 0;color:${cor};font-size:13px;text-align:right;">${valor}</td>
        </tr>`;
  const trajeto = [
    linha('Origem', escapeHtml(r.origemEndereco)),
    ...r.paradas.map((p, i) => linha(`Parada ${i + 1}`, escapeHtml(p))),
    linha('Destino', escapeHtml(r.destinoEndereco)),
    linha('Data / Hora', `${dataFmt} às ${horaFmt}`),
    r.distanciaKm != null ? linha('Distância', `${r.distanciaKm.toFixed(1).replace('.', ',')} km`) : '',
    r.duracaoMinutos != null ? linha('Duração', `${r.duracaoMinutos} min`) : '',
    r.categoriaNome ? linha('Categoria', escapeHtml(r.categoriaNome)) : '',
    r.motoristaNome ? linha('Motorista', escapeHtml(r.motoristaNome)) : '',
    r.veiculo ? linha('Veículo', `${escapeHtml(r.veiculo.descricao)} · ${escapeHtml(r.veiculo.placa)}`) : '',
    linha('Pagamento', escapeHtml(r.pagamentoMetodo ? (PAGAMENTO_LABEL[r.pagamentoMetodo] ?? r.pagamentoMetodo) : 'Não informado')),
  ].join('');
  const composicao = r.itens.map((i) => linha(escapeHtml(i.descricao), brl(i.valor), i.valor < 0 ? '#34d399' : '#e5e7eb')).join('');

  return base(`
    <div class="body">
      <p class="hi">Olá, ${escapeHtml(r.passageiroNome ?? 'passageiro')}!</p>
      <p>Obrigado por viajar com a gente. Este é o recibo da sua corrida <strong>#${escapeHtml(r.codigo)}</strong>.</p>

      <div class="kpi">
        <div class="label">Total pago</div>
        <div class="value">${brl(r.total)}</div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin:16px 0;">${trajeto}
      </table>

      <p style="font-size:13px;color:#9ca3af;font-weight:600;margin-top:24px;">Composição do valor</p>
      <table style="width:100%;border-collapse:collapse;margin:8px 0 16px;">${composicao}
        <tr style="border-top:1px solid #333;">
          <td style="padding:10px 0;color:#e5e7eb;font-size:14px;font-weight:700;">Total</td>
          <td style="padding:10px 0;color:#e5e7eb;font-size:14px;font-weight:700;text-align:right;">${brl(r.total)}</td>
        </tr>
      </table>

      <p style="font-size:13px;color:#6b7280;">Algo errado com o valor? Você pode contestar pelo app em Histórico › Detalhes da corrida.</p>
    </div>`);
}

/* ─── Reset de senha ─────────────────────────────────────── */
export function templateResetSenha(nome: string, resetUrl: string): string {
  return base(`
    <div class="body">
      <p class="hi">Olá, ${escapeHtml(nome)}!</p>
      <p>Recebemos uma solicitação para redefinir a senha da sua conta TechDriver.</p>
      <p>Clique no botão abaixo para criar uma nova senha. Este link é válido por <strong>1 hora</strong>.</p>
      <div style="text-align:center;margin:32px 0;">
        <a href="${resetUrl}" class="btn">Redefinir Minha Senha</a>
      </div>
      <p style="font-size:13px;color:#6b7280;">Se o botão não funcionar, copie e cole este link no seu navegador:</p>
      <p style="font-size:12px;color:#4b5563;word-break:break-all;font-family:monospace;">${resetUrl}</p>
      <p style="margin-top:24px;font-size:13px;color:#6b7280;">
        Se você não solicitou a redefinição de senha, ignore este e-mail. Sua senha permanece a mesma.
      </p>
    </div>`);
}

/* ─── Código de confirmação (Meu Perfil — troca de telefone/e-mail) ────── */
export function templateOtpVerificacao(nome: string, codigo: string, motivo: string): string {
  return base(`
    <div class="body">
      <p class="hi">Olá, ${escapeHtml(nome)}!</p>
      <p>Recebemos um pedido para ${motivo} na sua conta TechDriver.</p>
      <p>Use o código abaixo para confirmar. Ele é válido por <strong>10 minutos</strong>.</p>
      <div style="text-align:center;margin:32px 0;">
        <span style="display:inline-block;font-size:32px;letter-spacing:8px;font-weight:700;color:#111827;background:#f3f4f6;padding:16px 24px;border-radius:12px;">${codigo}</span>
      </div>
      <p style="margin-top:24px;font-size:13px;color:#6b7280;">
        Se você não pediu essa alteração, ignore este e-mail — nada será alterado sem o código.
      </p>
    </div>`);
}

/* ─── Saque solicitado ───────────────────────────────────── */
export function templateSaqueSolicitado(
  nome: string,
  valor: number,
  protocolo: string,
): string {
  return base(`
    <div class="body">
      <p class="hi">Olá, ${escapeHtml(nome)}!</p>
      <p>Recebemos a sua solicitação de saque. Aqui está a confirmação:</p>

      <div class="kpi">
        <div class="label">Valor solicitado</div>
        <div class="value">R$ ${valor.toFixed(2)}</div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Protocolo</td>
          <td style="padding:8px 0;color:#e5e7eb;font-size:13px;font-family:monospace;text-align:right;">${protocolo}</td>
        </tr>
        <tr style="border-top:1px solid #262626;">
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Status</td>
          <td style="padding:8px 0;text-align:right;"><span class="badge yellow">EM PROCESSAMENTO</span></td>
        </tr>
      </table>

      <p>O prazo de processamento é de <strong>1 a 3 dias úteis</strong>. Você receberá uma confirmação assim que o valor for transferido para sua conta cadastrada.</p>
      <p>Caso não tenha solicitado este saque, entre em contato com o suporte imediatamente.</p>
    </div>`);
}

/* ─── Credenciais de acesso (Recursos Humanos) ───────────────────────────── */
export function templateCredenciaisFuncionario(nome: string, login: string, senha: string, loginUrl: string): string {
  return base(`
    <div class="body">
      <p class="hi">Bem-vindo(a), ${escapeHtml(nome)}!</p>
      <p>Um acesso à plataforma TechDriver foi criado para você. Use as credenciais abaixo para o seu primeiro login.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Login</td>
          <td style="padding:8px 0;color:#e5e7eb;font-size:13px;font-family:monospace;text-align:right;">${login}</td>
        </tr>
        <tr style="border-top:1px solid #262626;">
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Senha Temporária</td>
          <td style="padding:8px 0;color:#e5e7eb;font-size:13px;font-family:monospace;text-align:right;">${senha}</td>
        </tr>
      </table>
      <div style="text-align:center;margin:32px 0;">
        <a href="${loginUrl}" class="btn">Acessar a Plataforma</a>
      </div>
      <p style="margin-top:24px;font-size:13px;color:#6b7280;">
        Por segurança, a troca desta senha será obrigatória no primeiro login. Se você não esperava este e-mail, entre em contato com o administrador da sua franquia.
      </p>
    </div>`);
}

/* ─── Credenciais do APP (motorista/passageiro cadastrado pelo painel) ───── */
export function templateCredenciaisApp(nome: string, perfil: 'MOTORISTA' | 'PASSAGEIRO', login: string, senha: string): string {
  const passos = perfil === 'MOTORISTA'
    ? 'Depois de trocar a senha, o app mostra o que ainda falta no seu cadastro (dados e documentos). Complete por lá: a franquia analisa e libera a sua conta para rodar.'
    : 'Depois de trocar a senha, confira os seus dados no app e aceite os termos de uso para começar a pedir corridas.';
  return base(`
    <div class="body">
      <p class="hi">Bem-vindo(a), ${escapeHtml(nome)}!</p>
      <p>A franquia criou o seu acesso ao <strong>app TechDriver</strong> como ${perfil === 'MOTORISTA' ? 'motorista' : 'passageiro'}. Abra o app e entre com os dados abaixo.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Login (e-mail)</td>
          <td style="padding:8px 0;color:#e5e7eb;font-size:13px;font-family:monospace;text-align:right;">${escapeHtml(login)}</td>
        </tr>
        <tr style="border-top:1px solid #262626;">
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Senha temporária</td>
          <td style="padding:8px 0;color:#e5e7eb;font-size:13px;font-family:monospace;text-align:right;">${escapeHtml(senha)}</td>
        </tr>
      </table>
      <p>No primeiro acesso o app pede para você <strong>criar uma senha nova</strong>. A senha temporária deixa de valer depois disso.</p>
      <p>${passos}</p>
      <p style="margin-top:24px;font-size:13px;color:#6b7280;">
        Se você não esperava este e-mail, entre em contato com a franquia TechDriver da sua cidade.
      </p>
    </div>`);
}

/* ─── Boas-vindas ao franqueado (cadastro de franquia pela Matriz) ────────── */
export function templateFranquiaCriada(
  nomeAdmin: string, nomeFranquia: string, login: string, senha: string, painelUrl: string,
): string {
  return base(`
    <div class="body">
      <p class="hi">Bem-vindo(a), ${escapeHtml(nomeAdmin)}!</p>
      <p>A franquia <strong>${escapeHtml(nomeFranquia)}</strong> foi criada na plataforma TechDriver e o seu
      painel de gestão já está liberado. É por ele que você configura toda a operação da sua unidade.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Endereço do painel</td>
          <td style="padding:8px 0;color:#93c5fd;font-size:13px;font-family:monospace;text-align:right;">${painelUrl}</td>
        </tr>
        <tr style="border-top:1px solid #262626;">
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Login</td>
          <td style="padding:8px 0;color:#e5e7eb;font-size:13px;font-family:monospace;text-align:right;">${login}</td>
        </tr>
        <tr style="border-top:1px solid #262626;">
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Senha temporária</td>
          <td style="padding:8px 0;color:#e5e7eb;font-size:13px;font-family:monospace;text-align:right;">${senha}</td>
        </tr>
      </table>
      <div style="text-align:center;margin:32px 0;">
        <a href="${painelUrl}" class="btn">Acessar meu painel</a>
      </div>
      <p style="font-size:14px;color:#d1d5db;"><strong>Próximos passos:</strong></p>
      <p style="font-size:13px;color:#9ca3af;line-height:1.7;">
        1. Acesse o painel e troque a senha (obrigatório no primeiro login).<br/>
        2. Configure a operação da sua unidade — categorias de corrida, tarifas, motoristas, veículos,
        formas de pagamento, marca e comunicação. <em>Os preços e a estratégia comercial são seus.</em><br/>
        3. Quando estiver tudo pronto, solicite a homologação à Matriz pelo próprio painel.<br/>
        4. Após a homologação, a Matriz ativa a operação e sua cidade passa a aparecer no aplicativo.
      </p>
      <p style="margin-top:24px;font-size:13px;color:#6b7280;">
        Se você não esperava este e-mail, entre em contato com a Matriz TechDriver.
      </p>
    </div>`);
}

/* ─── Teste de configuração (E-mail Corporativo, Plataforma & Integrações) ── */
export function templateTesteConfiguracao(remetente: string): string {
  return base(`
    <div class="body">
      <p class="hi">Configuração de e-mail funcionando! ✅</p>
      <p>Este é um e-mail de teste enviado a partir de <strong>Plataforma &amp; Integrações → E-mail Corporativo</strong>.</p>
      <p>Se você recebeu esta mensagem, os comunicados automáticos do sistema (redefinição de senha, credenciais de novos franqueados/funcionários, notificações de corrida) serão enviados a partir de:</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:13px;">Remetente configurado</td>
          <td style="padding:8px 0;color:#e5e7eb;font-size:13px;font-family:monospace;text-align:right;">${remetente}</td>
        </tr>
      </table>
    </div>`);
}
