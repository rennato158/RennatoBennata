// Envio de email por SMTP (sem dependências). Pensado para uma conta Gmail com "senha de app".
// Variáveis na Vercel:
//   SMTP_USER       email que envia (ex.: andersonbatatais@gmail.com)
//   SMTP_PASS       senha de app do Gmail (16 letras, gerada em myaccount.google.com/apppasswords)
//   SMTP_FROM_NAME  nome do remetente (opcional; padrão "Anderson Batatais")
//   SMTP_HOST / SMTP_PORT (opcionais; padrão smtp.gmail.com:465, conexão segura)
import tls from 'node:tls';
import crypto from 'node:crypto';

export const SITE_PADRAO = 'https://banco-de-atletas.vercel.app';

export function mailConfigured() { return !!(process.env.SMTP_USER && process.env.SMTP_PASS); }

const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

// Texto da mensagem de boas-vindas (o mesmo usado no envio automático e no app de email).
export function boasVindas({ email, site }) {
  const assunto = 'Bem-vindo ao banco de dados do Anderson Batatais';
  const texto = [
    'Estimado,',
    '',
    'Seja bem vindo ao banco de dados do Anderson Batatais. Aqui você poderá visualizar os atletas que foram selecionados com base em critérios técnicos.',
    '',
    'Qualquer dúvida entre em contato.',
    '',
    'Anderson Batatais',
    '',
    '—',
    'Acesso: ' + (site || SITE_PADRAO),
    'Entre com este email: ' + email,
  ].join('\n');
  return { assunto, texto };
}

const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const encWord = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`;

export async function sendMail({ to, subject, text }) {
  if (!mailConfigured()) { const e = new Error('Envio de email não configurado.'); e.code = 'nao_configurado'; throw e; }
  if (!EMAIL_RE.test(String(to))) throw new Error('Email de destino inválido.');
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER, pass = String(process.env.SMTP_PASS).replace(/\s+/g, '');
  const fromName = process.env.SMTP_FROM_NAME || 'Anderson Batatais';
  const dominio = user.split('@')[1] || 'localhost';
  const corpo = b64(String(text).replace(/\r?\n/g, '\r\n')).replace(/.{1,76}/g, '$&\r\n');
  const msg = [
    `From: ${encWord(fromName)} <${user}>`,
    `To: <${to}>`,
    `Subject: ${encWord(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomBytes(12).toString('hex')}@${dominio}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    corpo,
  ].join('\r\n');

  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host, port, servername: host });
    let buf = '', fim = false;
    const waiters = [];
    const timer = setTimeout(() => falha(new Error('O servidor de email não respondeu a tempo.')), 20000);
    function falha(e) { if (fim) return; fim = true; clearTimeout(timer); try { sock.destroy(); } catch (x) {} reject(e); }
    sock.on('error', e => falha(new Error('Não foi possível conectar ao servidor de email: ' + e.message)));
    sock.on('data', d => {
      buf += d.toString('utf8');
      // uma resposta termina na linha "NNN texto" (sem hífen depois do código)
      let m;
      while ((m = buf.match(/^(?:\d{3}-[^\n]*\n)*(\d{3}) [^\n]*\n/))) {
        const resp = m[0]; buf = buf.slice(resp.length);
        const w = waiters.shift(); if (w) w(resp);
      }
    });
    const read = () => new Promise(r => waiters.push(r));
    async function cmd(line, okCodes) {
      if (line != null) sock.write(line + '\r\n');
      const r = await read(); const code = +r.slice(0, 3);
      if (!okCodes.includes(code)) {
        const txt = r.trim().split('\n').pop();
        const e = new Error(code === 535 || code === 534 ? 'O Gmail recusou o login (confira SMTP_USER e a senha de app em SMTP_PASS).' : 'O servidor de email recusou o envio: ' + txt);
        throw e;
      }
      return r;
    }
    (async () => {
      try {
        await cmd(null, [220]);
        await cmd('EHLO banco-de-atletas', [250]);
        await cmd('AUTH LOGIN', [334]);
        await cmd(b64(user), [334]);
        await cmd(b64(pass), [235]);
        await cmd(`MAIL FROM:<${user}>`, [250]);
        await cmd(`RCPT TO:<${to}>`, [250, 251]);
        await cmd('DATA', [354]);
        await cmd(msg + '\r\n.', [250]);
        sock.write('QUIT\r\n');
        fim = true; clearTimeout(timer); sock.end(); resolve({ ok: true });
      } catch (e) { falha(e); }
    })();
  });
}
