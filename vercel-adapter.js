/* Banco de Atletas — adaptador para a versão publicada na Vercel.
   Oferece à página a mesma interface que ela usa dentro do Claude
   (claude.use('db' | 'assets' | 'downloads' | 'user')), mas falando com a API
   própria do projeto (/api/*), com login por email e senha. */
(function () {
  if (window.claude && window.claude.use) return; // dentro do Claude, usa o nativo

  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function api(method, url, body, headers) {
    const opt = { method, credentials: 'same-origin', headers: { ...(headers || {}) } };
    if (body instanceof Blob) { opt.body = body; opt.headers['Content-Type'] = 'application/octet-stream'; }
    else if (body !== undefined) { opt.body = JSON.stringify(body); opt.headers['Content-Type'] = 'application/json'; }
    const r = await fetch(url, opt);
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) {
      const err = { status: r.status, message: j.error || 'Falha na comunicação com o servidor.' };
      err.code = r.status === 401 || r.status === 403 ? 'invalid_argument' : r.status === 413 ? 'too_large' : r.status === 415 ? 'unsupported_type' : r.status === 429 ? 'rate_limited' : 'unavailable';
      if (r.status === 401) showLogin('Sua sessão expirou. Entre novamente.');
      else if (!(method === 'POST' && url.includes('acao=google'))) banner(err.message);
      throw err;
    }
    return j;
  }

  // Aviso fixo no topo quando o servidor recusa ou falha (mostra o motivo real)
  function banner(msg) {
    let b = document.getElementById('baBanner');
    if (!b) { b = document.createElement('div'); b.id = 'baBanner'; b.setAttribute('role', 'alert');
      b.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:120;max-width:calc(100% - 24px);background:#3A1A18;color:#FFD9DC;border:1px solid #FF7A85;border-radius:10px;padding:10px 14px;font:13px/1.4 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.4);cursor:pointer';
      b.onclick = () => { b.hidden = true; }; document.body.appendChild(b); }
    b.textContent = msg + '  (toque para fechar)'; b.hidden = false;
    clearTimeout(banner._t); banner._t = setTimeout(() => { b.hidden = true; }, 12000);
  }

  /* ---------- Login ---------- */
  let ME = null, loginResolve = null;
  const loginReady = new Promise(r => { loginResolve = r; });

  const css = `
  #baLogin{position:fixed;inset:0;z-index:100;display:grid;grid-template-columns:1.1fr 1fr;background:var(--bg,#08070B);overflow:auto}
  #baLogin .brand{position:relative;overflow:hidden;padding:48px clamp(24px,5vw,64px);display:flex;flex-direction:column;justify-content:center;gap:28px;
    background:#0B0912;color:#F3F0FA}
  #baLogin .brand svg.field{position:relative;display:block;width:100%;max-width:560px;height:auto;margin:8px 0;pointer-events:none}
  #baLogin .brand h1{font-family:var(--display);font-weight:700;text-transform:uppercase;font-size:clamp(40px,6vw,76px);line-height:.92;margin:10px 0 0;letter-spacing:.01em}
  #baLogin .brand h1 span{color:#B794FF}
  #baLogin .brand .eyebrow{color:#B794FF}
  #baLogin .brand p{max-width:420px;color:#B9B2CC;margin:14px 0 0;font-size:15px;line-height:1.55}
  #baLogin .feats{display:flex;flex-wrap:wrap;gap:8px;position:relative}
  #baLogin .feats span{font-family:var(--mono);font-size:11px;letter-spacing:.06em;text-transform:uppercase;border:1px solid rgba(183,148,255,.35);color:#D8CCFF;border-radius:999px;padding:5px 11px;background:rgba(8,7,11,.4)}
  #baLogin .side{display:grid;place-items:center;padding:32px 20px;background:var(--bg,#08070B)}
  #baLogin .box{width:min(380px,100%);display:flex;flex-direction:column;gap:14px}
  #baLogin .box h2{font-family:var(--display);font-size:30px;text-transform:uppercase;margin:0;line-height:1;color:var(--ink)}
  #baLogin .box .lead{color:var(--ink-2);margin:0;font-size:14px}
  #baLogin #baGoogle{min-height:44px;display:flex;justify-content:center}
  #baLogin .or{display:flex;align-items:center;gap:10px;color:var(--ink-3);font-size:12px;font-family:var(--mono);letter-spacing:.08em;text-transform:uppercase}
  #baLogin .or::before,#baLogin .or::after{content:"";flex:1;height:1px;background:var(--line-2)}
  #baLogin .err{color:var(--danger,#FF7A85);font-size:13px;min-height:18px}
  #baLogin .toggle{background:none;border:0;color:var(--accent-2);cursor:pointer;font-size:13px;padding:0;text-align:left}
  @media (max-width:820px){ #baLogin{grid-template-columns:1fr;grid-template-rows:auto 1fr} #baLogin .brand{padding:32px 20px 28px} #baLogin .brand svg.field{max-width:420px;margin:0 auto} #baLogin .side{place-items:start center;padding-top:28px} }
  .ba-user{display:inline-flex;align-items:center;gap:8px;font-size:12px;color:var(--ink-2);border:1px solid var(--line-2);border-radius:999px;padding:4px 6px 4px 12px}
  .ba-user b{color:var(--ink);font-weight:600}
  .ba-user .papel{font-family:var(--mono);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--accent-2)}
  .ba-user button{border:0;background:var(--surface-2);color:var(--ink-2);border-radius:999px;padding:4px 10px;cursor:pointer;font-size:12px}
  .ba-user button:hover{color:var(--ink);background:var(--surface-3)}
  .ba-sync{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line-2);background:transparent;color:var(--ink-2);border-radius:999px;padding:5px 12px;font:12px var(--body);cursor:pointer}
  .ba-sync i{width:8px;height:8px;border-radius:50%;background:#3DDC97;flex:none}
  .ba-sync[data-st=busy] i{background:#F5C451;animation:baPulse 1s ease-in-out infinite alternate}
  .ba-sync[data-st=off]{border-color:rgba(255,122,133,.5);color:#FFD9DC}
  .ba-sync[data-st=off] i{background:#FF7A85}
  @keyframes baPulse{to{opacity:.35}}
  #baInstallDlg ol{margin:0 0 10px;padding-left:20px} #baInstallDlg p{margin:8px 0 0}
  #baUsers table{min-width:0;width:100%}
  #baUsers td,#baUsers th{padding:8px 6px;font-size:13px}
  #baUsers th{position:static;cursor:default}
  `;
  document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  });

  let GOOGLE_ID = '';
  const FIELD_SVG = `<svg class="field" viewBox="0 0 400 270" fill="none" aria-hidden="true">
    <defs><clipPath id="baLens"><circle cx="262" cy="118" r="58"/></clipPath>
      <radialGradient id="baGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#B794FF" stop-opacity=".55"/><stop offset="1" stop-color="#B794FF" stop-opacity="0"/></radialGradient></defs>
    <g stroke="#8B5CF6" stroke-width="1.4" opacity=".75">
      <rect x="6" y="6" width="388" height="244" rx="3"/><line x1="200" y1="6" x2="200" y2="250"/><circle cx="200" cy="128" r="36"/>
      <rect x="6" y="66" width="60" height="124"/><rect x="6" y="98" width="22" height="60"/><rect x="334" y="66" width="60" height="124"/><rect x="372" y="98" width="22" height="60"/>
      <path d="M66 104a30 30 0 0 1 0 48M334 104a30 30 0 0 0 0 48"/>
    </g>
    <circle cx="200" cy="128" r="2.5" fill="#8B5CF6"/>
    <g fill="#8B5CF6" opacity=".55"><circle cx="40" cy="128" r="4"/><circle cx="96" cy="70" r="4"/><circle cx="92" cy="186" r="4"/><circle cx="150" cy="128" r="4"/><circle cx="170" cy="62" r="4"/><circle cx="168" cy="196" r="4"/><circle cx="236" cy="200" r="4"/><circle cx="330" cy="44" r="4"/><circle cx="318" cy="210" r="4"/></g>
    <g clip-path="url(#baLens)">
      <rect x="200" y="56" width="124" height="124" fill="#0B0912"/>
      <g transform="translate(262 118) scale(1.9) translate(-262 -118)" stroke="#B794FF" stroke-width="1" opacity=".9">
        <line x1="200" y1="6" x2="200" y2="250"/><circle cx="200" cy="128" r="36"/><rect x="334" y="66" width="60" height="124"/>
      </g>
      <circle cx="268" cy="112" r="24" fill="url(#baGlow)"/>
      <circle cx="268" cy="112" r="7" fill="#B794FF"/>
      <circle cx="268" cy="112" r="14" stroke="#B794FF" stroke-width="1.5" stroke-dasharray="3 4"/>
      <circle cx="230" cy="150" r="5" fill="#8B5CF6" opacity=".6"/><circle cx="300" cy="84" r="5" fill="#8B5CF6" opacity=".6"/>
    </g>
    <circle cx="262" cy="118" r="58" stroke="#B794FF" stroke-width="7"/>
    <circle cx="262" cy="118" r="52" stroke="#8B5CF6" stroke-width="1.2" opacity=".6"/>
    <path d="M304 160 346 202" stroke="#B794FF" stroke-width="14" stroke-linecap="round"/>
    <path d="M304 160 314 170" stroke="#0B0912" stroke-width="4" stroke-linecap="round" opacity=".6"/>
  </svg>`;

  async function afterLogin(user) {
    const wasLogged = !!ME; ME = user; $('#baLogin').hidden = true;
    await kvSet('me', user); setOnline(true); flush();
    if ($('#baSenha')) $('#baSenha').value = '';
    if (wasLogged) location.reload(); else { loginResolve(); mountUserBar(); }
  }
  function setupGoogle() {
    if (!GOOGLE_ID) return;
    const render = () => {
      try {
        google.accounts.id.initialize({ client_id: GOOGLE_ID, ux_mode: 'popup', auto_select: false,
          callback: async resp => {
            $('#baErr').textContent = '';
            try { const j = await api('POST', '/api/auth?acao=google', { credential: resp.credential }); afterLogin(j.user); }
            catch (err) { $('#baErr').textContent = err.message; }
          } });
        const light = document.documentElement.getAttribute('data-mode') === 'light';
        google.accounts.id.renderButton($('#baGoogle'), { type: 'standard', theme: light ? 'outline' : 'filled_black', size: 'large', text: 'signin_with', shape: 'pill', logo_alignment: 'left', locale: 'pt-BR', width: Math.min(380, $('#baGoogle').clientWidth || 340) });
      } catch (e) { $('#baGoogle').innerHTML = '<div class="hint">Não foi possível carregar o login do Google.</div>'; }
    };
    if (window.google && google.accounts) return render();
    const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.defer = true;
    sc.onload = render; sc.onerror = () => { $('#baGoogle').innerHTML = '<div class="hint">Não foi possível carregar o login do Google.</div>'; };
    document.head.appendChild(sc);
  }

  function showLogin(msg) {
    let el = $('#baLogin');
    if (!el) {
      el = document.createElement('div'); el.id = 'baLogin';
      el.innerHTML = `<section class="brand">
          <div style="position:relative"><div class="eyebrow">Observação técnica · Anderson Batatais</div>
          <h1>Banco de<br><span>Atletas</span></h1>
          <p>Sistema de monitoramento de atletas em observações.</p></div>
          ${FIELD_SVG}
        </section>
        <section class="side"><div class="box">
          <div><h2>Entrar</h2><p class="lead">Use a conta Google ou o email cadastrado pelo administrador.</p></div>
          <div id="baGoogleWrap"><div id="baGoogle"></div></div>
          <div class="or" id="baOr">ou</div>
          <button type="button" class="toggle" id="baShowPass">Entrar com email e senha</button>
          <form id="baForm" novalidate hidden style="display:flex;flex-direction:column;gap:12px">
            <div class="f"><label for="baEmail">Email</label><input id="baEmail" type="email" autocomplete="username" required></div>
            <div class="f"><label for="baSenha">Senha</label><input id="baSenha" type="password" autocomplete="current-password" required></div>
            <button class="btn primary" type="submit" style="justify-content:center">Entrar</button>
          </form>
          <div class="err" id="baErr" role="alert"></div>
          <div class="hint" style="margin:0">Acesso restrito a contas cadastradas. Peça seu acesso ao administrador do sistema.</div>
        </div></section>`;
      document.body.appendChild(el);
      const form = el.querySelector('#baForm');
      el.querySelector('#baShowPass').onclick = () => { form.hidden = false; el.querySelector('#baShowPass').hidden = true; setTimeout(() => $('#baEmail').focus(), 30); };
      if (!GOOGLE_ID) { el.querySelector('#baGoogleWrap').hidden = true; el.querySelector('#baOr').hidden = true; el.querySelector('#baShowPass').hidden = true; form.hidden = false; }
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const btn = form.querySelector('button[type=submit]'); btn.disabled = true; $('#baErr').textContent = '';
        try {
          const r = await fetch('/api/auth?acao=login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: $('#baEmail').value, senha: $('#baSenha').value }) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error || 'Não foi possível entrar.');
          afterLogin(j.user);
        } catch (err) { $('#baErr').textContent = err.message; }
        finally { btn.disabled = false; }
      });
      setupGoogle();
    }
    el.hidden = false;
    if (msg) $('#baErr').textContent = msg;
  }

  async function boot() {
    try { const c = await fetch('/api/auth?acao=config', { credentials: 'same-origin' }); if (c.ok) GOOGLE_ID = (await c.json()).googleClientId || ''; } catch (e) {}
    try {
      const r = await fetch('/api/auth', { credentials: 'same-origin', cache: 'no-store' });
      if (r.ok) { ME = (await r.json()).user; kvSet('me', ME); loginResolve(); mountUserBar(); flush(); return; }
    } catch (e) {
      // Sem internet: entra com o último usuário que usou este aparelho e trabalha com a cópia local.
      const cached = await kvGet('me');
      if (cached && cached.email) { ME = cached; setOnline(false); loginResolve(); mountUserBar(); return; }
      showLogin('Sem conexão com a internet. No primeiro acesso deste aparelho é preciso estar on-line.');
      return;
    }
    showLogin();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  function mountUserBar() {
    const bar = document.querySelector('header.top .actions');
    if (!bar || $('#baUserBar')) return;
    const papel = { admin: 'Administrador', editor: 'Editor', leitor: 'Leitura', visualizador: 'Visualização' }[ME.papel] || ME.papel;
    const el = document.createElement('div'); el.id = 'baUserBar'; el.className = 'ba-user';
    const sync = document.createElement('button'); sync.type = 'button'; sync.id = 'baSync'; sync.className = 'ba-sync'; sync.innerHTML = '<i></i><span class="t"></span>';
    sync.onclick = syncNow; bar.prepend(sync);
    el.innerHTML = `<span><b>${esc(ME.nome || ME.email)}</b> · <span class="papel">${esc(papel)}</span></span>` +
      (isStandalone() ? '' : `<button type="button" id="baInstall">Instalar app</button>`) +
      (ME.papel === 'admin' ? `<button type="button" id="baUsersBtn">Usuários</button>` : `<button type="button" id="baPassBtn">Senha</button>`) +
      `<button type="button" id="baOut">Sair</button>`;
    bar.prepend(el);
    $('#baOut').onclick = async () => {
      const b = $('#baOut');
      if (pending.length && b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = `Sair? ${pending.length} pendente(s)`; banner('Há alterações feitas sem internet que ainda não foram enviadas. Conecte-se e aguarde "Sincronizado" antes de sair, ou toque em Sair de novo para descartá-las.'); return; }
      try { await fetch('/api/auth?acao=logout', { method: 'POST', credentials: 'same-origin' }); } catch (e) {}
      await kvDel('me'); for (const c of ['atletas', 'shortlists', 'shortlistsSalvas', 'treinadores', 'historicoTreinadores', 'avaliacoesTreinadores']) await kvDel('col:' + c);
      await idbDo('outbox', 'readwrite', st => st.clear());
      try { await caches.delete(BLOB_CACHE); } catch (e) {}
      location.reload();
    };
    if ($('#baInstall')) $('#baInstall').onclick = openInstall;
    updateSync();
    if ($('#baUsersBtn')) $('#baUsersBtn').onclick = openUsers;
    if ($('#baPassBtn')) $('#baPassBtn').onclick = openPass;
  }

  /* ---------- Usuários (admin) ---------- */
  function modal(id, title, inner) {
    let el = document.getElementById(id);
    if (!el) { el = document.createElement('div'); el.id = id; el.className = 'picker'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el);
      el.addEventListener('click', e => { if (e.target === el) el.hidden = true; }); }
    el.innerHTML = `<div class="pk-box" style="width:min(620px,100%)"><div class="pk-head"><div><div class="eyebrow">Acesso ao sistema</div><h3>${title}</h3></div><button type="button" class="btn" data-close>Fechar</button></div>${inner}</div>`;
    el.querySelector('[data-close]').onclick = () => { el.hidden = true; };
    el.hidden = false; return el;
  }
  async function openUsers() {
    const el = modal('baUsers', 'Usuários', `
      <div class="hint" style="margin:0"><b>Editor</b> cadastra e altera atletas e shortlists. <b>Leitura</b> só consulta e exporta. <b>Visualização</b> só vê os atletas: sem shortlists, sem treinadores e sem exportar. <b>Administrador</b> também gerencia usuários. Sem senha, a pessoa entra com a conta Google do email cadastrado; com senha, entra por email e senha (ou pelas duas formas).</div>
      <div id="baUList" style="overflow:auto;max-height:300px;display:flex;flex-direction:column;gap:6px"><div class="hint" style="margin:0">Carregando…</div></div>
      <div class="section-t">Adicionar ou alterar usuário</div>
      <div class="fs">
        <div class="f s3"><label for="uEmail">Email</label><input id="uEmail" type="email" autocomplete="off"></div>
        <div class="f s3"><label for="uNome">Nome</label><input id="uNome" autocomplete="off"></div>
        <div class="f s3"><label for="uPapel">Papel</label><select id="uPapel"><option value="editor">Editor</option><option value="leitor">Leitura</option><option value="visualizador">Visualização (só atletas)</option><option value="admin">Administrador</option></select></div>
        <div class="f s3"><label for="uSenha">Senha (opcional, mín. 8)</label><input id="uSenha" type="text" autocomplete="off"></div>
      </div>
      <div class="hint" style="margin:0">Sem senha, a pessoa entra só com a conta Google desse email. Ao editar um usuário, deixe a senha em branco para manter a atual.</div>
      <label class="hint" style="margin:0;display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" id="uMail" checked style="width:auto;min-height:0"> Enviar email de boas-vindas ao salvar um usuário novo</label>
      <div class="hint" id="uMsg" style="margin:0"></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn primary" id="uSave">Salvar usuário</button></div>`);
    // Resultado do email de boas-vindas: enviado pelo servidor, ou (sem envio configurado) abre o app de email do administrador.
    function mailMsg(r) {
      if (!r || !r.email) return '';
      if (r.email === 'enviado') return ' Email de boas-vindas enviado para ' + esc(r.para) + '.';
      const href = 'mailto:' + encodeURIComponent(r.para) + '?subject=' + encodeURIComponent(r.assunto) + '&body=' + encodeURIComponent(r.texto);
      try { const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {}
      return (r.email === 'erro' ? ' O envio automático falhou (' + esc(r.emailErro) + ').' : '') + ' O email de boas-vindas foi aberto no seu app de email, pronto para enviar. Se não abriu, <a href="' + esc(href) + '">clique aqui</a>.';
    }
    async function load() {
      try {
        const { users, adminPrincipal } = await api('GET', '/api/users');
        // Um cartão por usuário: os botões quebram para a linha de baixo em telas estreitas e nunca ficam escondidos.
        const card = (info, botoes) => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;border:1px solid rgba(127,127,127,.25);border-radius:8px">
            <div style="flex:1 1 200px;min-width:0"><div style="font-weight:600;overflow-wrap:anywhere">${info[0]}</div><div class="hint" style="margin:0">${info[1]}</div></div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">${botoes}</div></div>`;
        const B = 'style="padding:4px 10px;min-height:0"';
        el.querySelector('#baUList').innerHTML = (adminPrincipal ? card([esc(adminPrincipal), 'Administrador principal · Google e senha · não pode ser removido'], '') : '') +
          users.map(u => card([esc(u.email), [esc(u.nome), { admin: 'Administrador', editor: 'Editor', leitor: 'Leitura', visualizador: 'Visualização' }[u.papel] || esc(u.papel), u.senha ? 'Google e senha' : 'Google'].filter(Boolean).join(' · ')],
            `<button type="button" class="btn" data-ed="${esc(u.email)}" data-n="${esc(u.nome)}" data-p="${esc(u.papel)}" ${B}>Editar</button>
            <button type="button" class="btn" data-bv="${esc(u.email)}" ${B}>Boas-vindas</button>
            <button type="button" class="btn danger" data-rm="${esc(u.email)}" ${B}>Remover</button>`)).join('') ||
          '<div class="hint" style="margin:0">Nenhum usuário cadastrado além do administrador principal.</div>';
      } catch (e) { el.querySelector('#baUList').innerHTML = `<div class="hint" style="margin:0">${esc(e.message)}</div>`; }
    }
    el.querySelector('#baUList').addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ed) { el.querySelector('#uEmail').value = b.dataset.ed; el.querySelector('#uNome').value = b.dataset.n; el.querySelector('#uPapel').value = b.dataset.p; el.querySelector('#uSenha').value = ''; el.querySelector('#uNome').focus(); }
      if (b.dataset.bv) {
        const m = el.querySelector('#uMsg'); m.textContent = 'Enviando…'; b.disabled = true;
        try { const r = await api('POST', '/api/users?acao=boasvindas', { email: b.dataset.bv }); m.innerHTML = mailMsg(r).trim(); }
        catch (err) { m.textContent = err.message; }
        b.disabled = false;
      }
      if (b.dataset.rm) {
        const m = el.querySelector('#uMsg');
        if (b.dataset.sure !== '1') {
          el.querySelectorAll('#baUList [data-rm]').forEach(x => { x.dataset.sure = ''; x.textContent = 'Remover'; });
          b.dataset.sure = '1'; b.textContent = 'Confirmar remoção';
          m.textContent = 'Clique em "Confirmar remoção" para tirar o acesso de ' + b.dataset.rm + '.';
          return;
        }
        b.disabled = true;
        try { await api('DELETE', '/api/users?email=' + encodeURIComponent(b.dataset.rm)); m.textContent = 'Usuário ' + b.dataset.rm + ' removido. Ele não consegue mais entrar no sistema.'; load(); }
        catch (err) { m.textContent = err.message; b.disabled = false; }
      }
    });
    el.querySelector('#uSave').onclick = async () => {
      const m = el.querySelector('#uMsg'); m.textContent = '';
      try {
        const novo = !Array.from(el.querySelectorAll('#baUList [data-ed]')).some(x => x.dataset.ed.toLowerCase() === el.querySelector('#uEmail').value.trim().toLowerCase());
        const r = await api('POST', '/api/users', { email: el.querySelector('#uEmail').value, nome: el.querySelector('#uNome').value, papel: el.querySelector('#uPapel').value, senha: el.querySelector('#uSenha').value || undefined, enviarEmail: novo && el.querySelector('#uMail').checked });
        m.innerHTML = esc(r.criado ? 'Usuário criado.' : 'Usuário atualizado.') + mailMsg(r) + (r.criado && el.querySelector('#uSenha').value ? ' A senha não vai no email: informe-a à pessoa por outro meio.' : '');
        ['#uEmail', '#uNome', '#uSenha'].forEach(s => el.querySelector(s).value = ''); load();
      } catch (err) { m.textContent = err.message; }
    };
    load();
  }
  function openPass() {
    const el = modal('baPass', 'Trocar senha', `
      <div class="fs"><div class="f"><label for="pAtual">Senha atual</label><input id="pAtual" type="password" autocomplete="current-password"></div>
      <div class="f"><label for="pNova">Nova senha (mín. 8)</label><input id="pNova" type="password" autocomplete="new-password"></div></div>
      <div class="hint" id="pMsg" style="margin:0"></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn primary" id="pSave">Salvar nova senha</button></div>`);
    el.querySelector('#pSave').onclick = async () => {
      const m = el.querySelector('#pMsg');
      try { await api('POST', '/api/auth?acao=senha', { atual: el.querySelector('#pAtual').value, nova: el.querySelector('#pNova').value }); m.textContent = 'Senha alterada.'; }
      catch (err) { m.textContent = err.message; }
    };
  }

  /* ---------- Modo offline: cópia local (IndexedDB) + fila de alterações ----------
     Tudo que é lido do servidor fica guardado no aparelho. Alterações feitas sem
     internet entram numa fila e são enviadas, na ordem, quando a conexão volta. */
  const IDB_NAME = 'ba-offline', BLOB_CACHE = 'ba-blobs';
  let _idb = null;
  function idb() {
    if (_idb) return _idb;
    _idb = new Promise((res, rej) => {
      const rq = indexedDB.open(IDB_NAME, 1);
      rq.onupgradeneeded = () => { const d = rq.result; d.createObjectStore('kv'); d.createObjectStore('outbox', { keyPath: 'k', autoIncrement: true }); };
      rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
    });
    return _idb;
  }
  async function idbDo(store, mode, fn) {
    try {
      const d = await idb();
      return await new Promise((res, rej) => { const tx = d.transaction(store, mode); const r = fn(tx.objectStore(store)); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
    } catch (e) { return undefined; }
  }
  const kvGet = k => idbDo('kv', 'readonly', s => s.get(k));
  const kvSet = (k, v) => idbDo('kv', 'readwrite', s => s.put(v, k));
  const kvDel = k => idbDo('kv', 'readwrite', s => s.delete(k));
  const isNetErr = e => !e || e.name === 'TypeError' || e.offline;

  let pending = [];            // fila em memória (espelho do IndexedDB)
  let online = navigator.onLine !== false;
  let lastSync = null, syncing = false;
  const pendingReady = idbDo('outbox', 'readonly', s => s.getAll()).then(v => { pending = (v || []).sort((a, b) => a.k - b.k); updateSync(); });

  /* ---------- db (mesma interface usada pela página) ---------- */
  const subs = {}; // col -> { server, loaded, listeners:Set, timer }
  const POLL = 20000;
  const sub = col => subs[col] || (subs[col] = { server: [], loaded: false, listeners: new Set(), timer: null });
  function effective(col) {
    const m = new Map(sub(col).server.map(d => [d.id, d.data]));
    for (const op of pending) {
      if (op.col !== col) continue;
      if (op.op === 'put') m.set(op.id, op.data);
      else if (op.op === 'patch') { const cur = { ...(m.get(op.id) || {}) }; for (const [k, v] of Object.entries(op.data)) { if (v && typeof v === 'object' && v.__delete__ === true) delete cur[k]; else cur[k] = v; } m.set(op.id, cur); }
      else if (op.op === 'del') m.delete(op.id);
    }
    return [...m].map(([id, data]) => ({ id, data }));
  }
  const hasPending = (col, id) => pending.some(o => o.col === col && (id == null || o.id === id));
  function snapDoc(col, id) {
    const d = effective(col).find(x => x.id === id);
    return { id, exists: !!d, data: () => (d ? d.data : undefined), metadata: { fromCache: !online, hasPendingWrites: hasPending(col, id) } };
  }
  function snapCol(col) {
    const docs = effective(col).map(d => ({ id: d.id, exists: true, data: () => d.data, metadata: {} }));
    return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: !online, hasPendingWrites: hasPending(col) } };
  }
  function notify(col) {
    sub(col).listeners.forEach(l => { try { l.id ? l.fn(snapDoc(col, l.id)) : l.fn(snapCol(col)); } catch (e) { console.error(e); } });
  }
  async function loadCached(col) {
    const s = sub(col); if (s.loaded) return;
    const cached = await kvGet('col:' + col);
    if (!s.loaded && Array.isArray(cached)) { s.server = cached; s.loaded = true; notify(col); }
  }
  async function refresh(col) {
    const s = sub(col);
    try {
      const r = await fetch('/api/data?col=' + encodeURIComponent(col), { credentials: 'same-origin', cache: 'no-store' });
      if (r.status === 401) { showLogin('Sua sessão expirou. Entre novamente.'); throw { status: 401 }; }
      if (!r.ok) throw { status: r.status };
      const { docs } = await r.json();
      s.server = docs; s.loaded = true; setOnline(true); lastSync = new Date();
      kvSet('col:' + col, docs);
      notify(col); updateSync();
      if (col === 'atletas' || col === 'treinadores') prefetchPhotos(docs);
    } catch (e) {
      if (isNetErr(e)) { setOnline(false); await loadCached(col); }
      if (!s.loaded) notify(col);
    }
  }
  // Baixa para o aparelho todas as fotos dos atletas (não só as que aparecem na tela),
  // para que estejam disponíveis quando não houver internet.
  let prefetchChain = Promise.resolve();
  const prefetchPhotos = docs => { prefetchChain = prefetchChain.then(() => doPrefetch(docs)); };
  async function doPrefetch(docs) {
    if (!('caches' in window)) return;
    try {
      const c = await caches.open(BLOB_CACHE);
      const ids = [...new Set(docs.flatMap(d => [d.data && d.data.fotoAsset, d.data && d.data.fotoOrig]).filter(Boolean))];
      const faltam = [];
      for (const id of ids) if (!(await c.match('/_blob/' + id))) faltam.push(id);
      await Promise.all([0, 1, 2, 3].map(async () => {
        while (faltam.length && online) {
          const id = faltam.shift();
          try { const r = await fetch('/_blob/' + id, { credentials: 'same-origin' }); if (r.ok) await c.put('/_blob/' + id, r); } catch (e) { break; }
        }
      }));
    } catch (e) {}
  }
  const refreshAll = () => Promise.all(Object.keys(subs).map(refresh));
  function subscribe(col, id, fn) {
    const s = sub(col);
    const l = { id, fn }; s.listeners.add(l);
    pendingReady.then(() => (s.loaded ? fn(id ? snapDoc(col, id) : snapCol(col)) : loadCached(col))).then(() => refresh(col));
    if (!s.timer) s.timer = setInterval(() => { if (!document.hidden && online) { flush(); refresh(col); } }, POLL);
    return () => { s.listeners.delete(l); };
  }

  async function enqueue(op) {
    op.ts = Date.now();
    const k = await idbDo('outbox', 'readwrite', s => s.add(op));
    op.k = k != null ? k : Date.now() + Math.random();
    pending.push(op);
    if (op.col) notify(op.col);
    updateSync();
    flush();
  }
  async function sendOp(op) {
    const q = op.col ? `/api/data?col=${encodeURIComponent(op.col)}&id=${encodeURIComponent(op.id)}` : '';
    let r;
    if (op.op === 'put' || op.op === 'patch') r = await fetch(q, { method: op.op === 'put' ? 'PUT' : 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(op.data) });
    else if (op.op === 'del') r = await fetch(q, { method: 'DELETE', credentials: 'same-origin' });
    else if (op.op === 'upload') r = await fetch('/api/upload', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream', 'x-type': op.type, 'x-id': op.id }, body: op.blob });
    else if (op.op === 'assetDel') r = await fetch('/api/upload?id=' + encodeURIComponent(op.id), { method: 'DELETE', credentials: 'same-origin' });
    else return;
    if (r.ok) return;
    let j = {}; try { j = await r.json(); } catch (e) {}
    const err = { status: r.status, message: j.error || 'Falha ao sincronizar.' };
    if (r.status >= 500 || r.status === 429) err.offline = true; // tenta de novo depois
    throw err;
  }
  async function flush() {
    await pendingReady;
    if (syncing || !pending.length) return updateSync();
    syncing = true; updateSync();
    const cols = new Set(); let ok = 0;
    try {
      while (pending.length) {
        const op = pending[0];
        try { await sendOp(op); ok++; }
        catch (e) {
          if (e.status === 401) { showLogin('Entre novamente para enviar as alterações feitas sem internet.'); break; }
          if (isNetErr(e)) { if (!e.status) setOnline(false); break; }
          banner('Uma alteração não pôde ser salva no servidor: ' + e.message);
        }
        await idbDo('outbox', 'readwrite', s => s.delete(op.k));
        pending.shift(); if (op.col) cols.add(op.col);
      }
      if (ok) setOnline(true);
    } finally { syncing = false; }
    updateSync();
    if (cols.size) Object.keys(subs).forEach(c => refresh(c));
  }

  function docRef(col, id) {
    return {
      id, path: col + '/' + id,
      get: async () => { await pendingReady; await loadCached(col); await refresh(col); return snapDoc(col, id); },
      set: async data => enqueue({ op: 'put', col, id, data: JSON.parse(JSON.stringify(data)) }),
      update: async data => enqueue({ op: 'patch', col, id, data: JSON.parse(JSON.stringify(data)) }),
      delete: async () => enqueue({ op: 'del', col, id }),
      onSnapshot: (fn, err) => subscribe(col, id, fn, err),
    };
  }
  function colRef(col) {
    return {
      path: col,
      doc: id => docRef(col, id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 8))),
      add: async data => { const r = docRef(col, Date.now().toString(36) + Math.random().toString(36).slice(2, 8)); await r.set(data); return r; },
      get: async () => { await pendingReady; await loadCached(col); await refresh(col); return snapCol(col); },
      onSnapshot: (fn, err) => subscribe(col, null, fn, err),
      where() { return this; }, orderBy() { return this; }, limit() { return this; },
    };
  }
  const db = { collection: colRef, doc: path => { const [c, i] = String(path).split('/'); return docRef(c, i); } };

  const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  const assets = {
    // A foto ganha o identificador aqui mesmo: aparece na hora (cópia local) e sobe quando houver internet.
    upload: async (blob, opts = {}) => {
      const type = opts.type || blob.type || 'image/jpeg';
      if (!/^image\/(jpeg|png|webp|gif)$/.test(type)) throw { code: 'unsupported_type', message: 'Formato não aceito. Use JPG, PNG, WEBP ou GIF.' };
      if (blob.size > 4_000_000) throw { code: 'too_large', message: 'Arquivo grande demais (máx. 4 MB).' };
      const id = newId();
      try { const c = await caches.open(BLOB_CACHE); await c.put('/_blob/' + id, new Response(blob, { headers: { 'Content-Type': type } })); } catch (e) {}
      await enqueue({ op: 'upload', id, type, blob });
      return { id, url: '/_blob/' + id, sizeBytes: blob.size, contentType: type };
    },
    delete: async id => {
      id = String(id).replace(/^\/_blob\//, '');
      try { const c = await caches.open(BLOB_CACHE); await c.delete('/_blob/' + id); } catch (e) {}
      await enqueue({ op: 'assetDel', id });
      return { deleted: true };
    },
    list: async () => ({ assets: [], usage: {} }),
  };

  /* ---------- Indicador de sincronização ---------- */
  function setOnline(v) { if (online !== v) { online = v; updateSync(); } }
  function updateSync() {
    const el = document.getElementById('baSync'); if (!el) return;
    const n = pending.length;
    let st, txt;
    if (!online) { st = 'off'; txt = n ? `Offline · ${n} ${n === 1 ? 'alteração pendente' : 'alterações pendentes'}` : 'Offline · usando cópia local'; }
    else if (syncing || n) { st = 'busy'; txt = `Sincronizando${n ? ' ' + n : ''}…`; }
    else { st = 'ok'; txt = 'Sincronizado'; }
    el.dataset.st = st; el.querySelector('.t').textContent = txt;
    el.title = (lastSync ? 'Última sincronização: ' + lastSync.toLocaleString('pt-BR') + '. ' : '') + 'Toque para sincronizar agora.';
  }
  async function syncNow() { setOnline(navigator.onLine !== false); await flush(); await refreshAll(); updateSync(); }
  window.addEventListener('online', () => { setOnline(true); syncNow(); });
  window.addEventListener('offline', () => setOnline(false));
  window.addEventListener('focus', () => { if (ME) syncNow(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ME) syncNow(); });

  const downloads = {
    save: async ({ filename, data }) => {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return { status: 'saved' };
    },
  };

  const user = {
    isOwner: async () => !!ME && ME.papel === 'admin',
    canEdit: async () => !!ME && (ME.papel === 'admin' || ME.papel === 'editor'),
    can: async n => (n === 'data.write' || n === 'assets.write' || n === 'files.write') ? (!!ME && (ME.papel === 'admin' || ME.papel === 'editor')) : false,
    role: async () => (ME ? ME.papel : null),
    me: async () => ({ id: ME ? ME.email : null, name: ME ? (ME.nome || '') : '', email: ME ? ME.email : null }),
    id: async () => (ME ? ME.email : null),
  };

  /* ---------- Instalar como app (Mac, iPad, tablets) ---------- */
  let installEvt = null;
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  window.addEventListener('appinstalled', () => { const b = $('#baInstall'); if (b) b.remove(); });
  async function openInstall() {
    if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (e) {} installEvt = null; return; }
    const ua = navigator.userAgent, ipad = /iPad|iPhone/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const safariMac = !ipad && /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua);
    const passo = ipad
      ? '<ol><li>Abra este endereço no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b> (quadrado com seta para cima).</li><li>Escolha <b>Adicionar à Tela de Início</b> e toque em <b>Adicionar</b>.</li></ol>'
      : safariMac
      ? '<ol><li>No Safari, abra o menu <b>Arquivo</b>.</li><li>Clique em <b>Adicionar ao Dock…</b> e depois em <b>Adicionar</b>.</li></ol><p>No Chrome, use o ícone de instalar na barra de endereço.</p>'
      : '<ol><li>No <b>Chrome</b> ou <b>Edge</b>, clique no ícone de instalar na barra de endereço (computador com seta).</li><li>Ou abra o menu <b>⋮</b> e escolha <b>Instalar app</b> / <b>Adicionar à tela inicial</b>.</li></ol><p>No iPad use o Safari; no Mac, o Safari (Arquivo → Adicionar ao Dock) ou o Chrome.</p>';
    modal('baInstallDlg', 'Instalar o app', `<div class="hint" style="margin:0;font-size:14px;line-height:1.6">${passo}
      <p>Depois de instalado, o Banco de Atletas abre em janela própria, com ícone, e funciona <b>sem internet</b>: o que você cadastrar fica guardado no aparelho e é enviado ao site sozinho quando a conexão voltar.</p>
      <p>No primeiro acesso pelo app instalado, entre com a sua conta uma vez com internet.</p></div>`);
  }
  if ('serviceWorker' in navigator) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });

  window.claude = {
    use: async name => {
      await loginReady;
      if (name === 'db') return db;
      if (name === 'assets') return ME && (ME.papel === 'admin' || ME.papel === 'editor') ? assets : null;
      if (name === 'downloads') return downloads;
      if (name === 'user') return user;
      return null;
    },
  };
})();
