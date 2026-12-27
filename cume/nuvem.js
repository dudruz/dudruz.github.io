/* Conta, sincronização e avisos. A chave abaixo é pública por natureza: quem protege os dados são as regras do banco. */
const NUVEM = (() => {
  const URL_ = 'https://efyqxkmyhhfsgevlbqmc.supabase.co', CHAVE = 'sb_publishable_m3fiuObdnDacBxSwEToVMA_yqbvpLMJ';
  const sb = window.supabase.createClient(URL_, CHAVE);
  const CLI = Math.random().toString(36).slice(2, 10);
  // JSON com chaves em ordem, para comparar o que está aqui com o que voltou do banco
  const can = o => Array.isArray(o) ? '[' + o.map(x => can(x ?? null)).join(',') + ']' : o && typeof o == 'object' ? '{' + Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + can(o[k])).join(',') + '}' : JSON.stringify(o ?? null);
  const MEUS = ['hab', 'tar', 'fichas', 'treinos', 'focos', 'refs', 'livros', 'planos', 'prazos', 'revs', 'est'], DIV = ['contas', 'tx', 'cartoes', 'comp', 'cofre', 'inv'];

  /* estado do app -> linhas do banco */
  function linhas(S) {
    const p = S.p, M = new Map(), por = (d, l, i, x) => M.set(`${d}|${l}|${i}`, can(x));
    for (const l of MEUS) for (const x of S[l]) por(p, l, x.id, x);
    for (const l of DIV) for (const x of S[l]) por(x.e == 'casa' ? 'casa' : p, l, x.id, x);
    for (const x of S.metas) por(x.p == 'casa' ? 'casa' : p, 'metas', x.id, x);
    for (const x of S.viagens) por('casa', 'viagens', x.id, x);
    for (const [d, v] of Object.entries(S.log[p])) if (Object.keys(v).length) por(p, 'log', d, v);
    for (const k of Object.keys(S.rlog)) por(p, 'rlog', k, 1);
    for (const [u, v] of Object.entries(S.uf)) por('casa', 'uf', u, v);
    if (S.premio) por('casa', 'premio', 'premio', S.premio);
    por(p, 'conf', 'conf', { tema: S.tema, modo: S.modo, lido: S.lido[p] || 0, ini: S.ini, sub: S.sub[p] });
    if (S.foto) por(p, 'foto', 'foto', S.foto);
    return M;
  }
  /* linhas do banco -> estado do app */
  function montar(S, M) {
    const p = S.p;
    for (const l of [...MEUS, ...DIV, 'metas', 'viagens']) S[l] = [];
    S.log[p] = {}; S.rlog = {}; S.uf = {}; S.premio = ''; S.foto = '';
    for (const [k, j] of M) {
      const [, l, i] = k.split('|'), v = JSON.parse(j);
      if (!/^[\w-]+$/.test(i) || v == null) continue;
      if (l == 'log') S.log[p][i] = v; else if (l == 'rlog') S.rlog[i] = 1; else if (l == 'uf') S.uf[i] = v == 'v' ? 'v' : 'q';
      else if (l == 'premio') S.premio = v; else if (l == 'foto') S.foto = v;
      else if (l == 'conf') { S.tema = v.tema; S.modo = v.modo; S.lido[p] = Math.max(S.lido[p] || 0, v.lido || 0); S.ini = v.ini < S.ini ? v.ini : S.ini; S.sub[p] = v.sub; }
      else if (Array.isArray(S[l])) S[l].push({ ...v, id: i });
    }
  }

  let S, on = {}, base = {}, resUlt = '', eu, canal, tm, rodando, denovo, situacao = 'ok';
  const chave = () => 'cume:' + eu.id;
  const guardar = () => { try { localStorage.setItem(chave(), JSON.stringify({ S, base })); } catch {} };
  const diz = s => { if (s != situacao) { situacao = s; on.situacao?.(s); } };
  const agendar = (ms = 700) => { clearTimeout(tm); tm = setTimeout(sincronizar, ms); };
  function salvar() { guardar(); diz('salvando'); agendar(); }

  function mudou() {
    const M = linhas(S), L = [];
    for (const [k, j] of M) if (base[k] !== j) L.push([k, j]);
    for (const k in base) if (!M.has(k)) L.push([k, null]);
    return L;
  }
  async function sincronizar() {
    if (!S) return;
    if (rodando) { denovo = 1; return; }
    rodando = 1; const dono = S;
    try {
      while (S.fila.length) {
        const f = S.fila[0], { tab, ...r } = f, { error } = await sb.from(tab).insert(r);
        if (S !== dono) return;
        if (error && error.code != '23505') { if (!error.code || /^(PGRST30|08|57)/.test(error.code)) throw error; console.warn(error.message); on.recusado?.(f); }
        else if (!error && (tab == 'desafios' || r.x)) avisar(tab == 'desafios' ? { desafio: r.id } : { mensagem: r.id });
        S.fila.shift(); guardar();
      }
      const L = mudou();
      for (let i = 0; i < L.length; i += 200) {
        const parte = L.slice(i, i + 200);
        const { error } = await sb.from('itens').upsert(parte.map(([k, j]) => { const [dono, lista, id] = k.split('|'); return { dono, lista, id, dados: j == null ? null : JSON.parse(j), apagado: j == null, cli: CLI }; }));
        if (error) throw error; if (S !== dono) return;
        for (const [k, j] of parte) j == null ? delete base[k] : base[k] = j;
      }
      const r = can(on.resumo());
      if (r != resUlt) { const { error } = await sb.from('resumos').upsert({ p: S.p, dados: JSON.parse(r) }); if (error) throw error; resUlt = r; }
      guardar(); diz('ok');
    } catch (e) { console.warn('sync', e?.message); if (S === dono) { diz('fora'); agendar(20000); } }
    finally { rodando = 0; if (denovo) { denovo = 0; agendar(100); } }
  }

  async function puxarItens(primeira) {
    const dono = S, R = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await sb.from('itens').select('dono,lista,id,dados,apagado').order('dono').order('lista').order('id').range(i, i + 999);
      if (error) throw error; R.push(...data); if (data.length < 1000) break;
    }
    if (S !== dono) return;
    if (!primeira) await on.livre(); // espera fechar o formulário aberto, para não trocar o item no meio da edição
    if (S !== dono) return;
    const M = linhas(S), sujo = new Set(primeira ? [] : mudou().map(x => x[0])); let n = 0;
    for (const r of R) {
      const k = `${r.dono}|${r.lista}|${r.id}`; if (sujo.has(k)) continue;
      const j = r.apagado ? undefined : can(r.dados); if (base[k] === j) continue;
      if (j === undefined) { delete base[k]; M.delete(k); } else { base[k] = j; M.set(k, j); } n++;
    }
    if (n) { montar(S, M); guardar(); if (!primeira) on.mudou(); }
  }
  async function puxarSocial(primeira) {
    const dono = S, [m, d, r] = await Promise.all([sb.from('mensagens').select('id,de,x,des,t').order('t', { ascending: false }).limit(300), sb.from('desafios').select('*').order('t', { ascending: false }).limit(1000), sb.from('resumos').select('p,dados').neq('p', S.p).maybeSingle()]);
    for (const x of [m, d, r]) if (x.error) throw x.error;
    if (S !== dono) return;
    const antes = can([S.msg, S.des, S.res]), F = t => S.fila.filter(f => f.tab == t);
    S.msg = [...m.data.reverse().map(x => ({ ...x, t: Date.parse(x.t) })), ...S.msg.filter(x => F('mensagens').some(f => f.id == x.id))].filter((x, i, a) => a.findIndex(y => y.id == x.id) == i);
    S.des = [...d.data.filter(x => x.st != 'del').map(x => ({ ...x, t: Date.parse(x.t) })), ...S.des.filter(x => F('desafios').some(f => f.id == x.id) && !d.data.some(y => y.id == x.id))];
    S.res = r.data?.dados || { t: 1, tot: 0, dias: {} };
    if (can([S.msg, S.des, S.res]) != antes) { guardar(); if (!primeira) on.mudou(); }
  }
  let ti, ts;
  const tenta = f => async () => { if (!S) return; try { await f(); } catch (e) { console.warn('puxar', e?.message); } };
  const logoItens = (ms = 400) => { clearTimeout(ti); ti = setTimeout(tenta(puxarItens), ms); }, logoSocial = (ms = 150) => { clearTimeout(ts); ts = setTimeout(tenta(puxarSocial), ms); };
  function tudo() { if (S) { agendar(0); logoItens(300); logoSocial(0); } }

  async function ligar() {
    canal && sb.removeChannel(canal);
    canal = sb.channel('cume').on('postgres_changes', { event: '*', schema: 'public', table: 'itens' }, e => { if (e.new?.cli != CLI) logoItens(); });
    for (const t of ['mensagens', 'desafios', 'resumos']) canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => logoSocial());
    canal.subscribe(s => { if (s == 'SUBSCRIBED') tudo(); });
  }
  async function abrir(user, novo) {
    eu = { id: user.id, email: user.email };
    let c; try { c = JSON.parse(localStorage.getItem(chave())); } catch {}
    if (!c?.S) {
      const { data, error } = await sb.from('membros').select('p').eq('user_id', user.id).maybeSingle();
      if (error) throw Error('Sem conexão. Tente de novo.');
      if (!data) { await sb.auth.signOut(); throw Error('Esta conta não faz parte do Cume.'); }
      S = novo(data.p); base = {};
      try { await puxarItens(1); await puxarSocial(1); } catch (e) { S = null; throw Error('Não consegui carregar seus dados. Tente de novo.'); }
    } else { S = c.S; base = c.base || {}; }
    guardar(); ligar(); return S;
  }
  async function avisar(b) { try { await sb.functions.invoke('avisar', { body: b }); } catch {} }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) tudo(); });
  addEventListener('online', tudo);
  return {
    on, salvar, abrir, tudo, get situacao() { return situacao; }, get email() { return eu?.email; },
    sessao: async () => (await sb.auth.getSession()).data.session?.user,
    async entrar(email, password) { const { data, error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw Error(/invalid/i.test(error.message) ? 'E-mail ou senha não conferem.' : 'Não consegui entrar. Veja a conexão e tente de novo.'); return data.user; },
    async cadastrar(codigo, email, senha) { let r; try { r = await fetch(URL_ + '/functions/v1/cadastro', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CHAVE }, body: JSON.stringify({ codigo, email, senha }) }); } catch { throw Error('Sem conexão. Tente de novo.'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.erro || 'Não foi possível criar a conta.'); },
    async senha(nova) { const { error } = await sb.auth.updateUser({ password: nova }); if (error) throw Error(/different/i.test(error.message) ? 'Use uma senha diferente da atual.' : 'Não consegui trocar. Saia, entre de novo e repita.'); },
    enviar(tab, r) { S.fila.push({ tab, ...r }); guardar(); agendar(0); },
    async desafio(id, st) { const { error } = await sb.rpc('mudar_desafio', { alvo: id, novo: st }); if (error) throw error; if (st != 'del') avisar({ desafio: id }); logoSocial(0); },
    async pendente() { await sincronizar(); return S.fila.length + mudou().length; },
    async sair() {
      try { const g = await navigator.serviceWorker?.getRegistration(), s = await g?.pushManager?.getSubscription(); if (s) { await sb.from('aparelhos').delete().eq('endpoint', s.endpoint); await s.unsubscribe(); } } catch {}
      canal && sb.removeChannel(canal); clearTimeout(tm); clearTimeout(ti); clearTimeout(ts);
      try { localStorage.removeItem(chave()); } catch {} S = null; base = {}; resUlt = ''; await sb.auth.signOut({ scope: 'local' });
    },
    async avisos() {
      const ios = /iPhone|iPad/.test(navigator.userAgent), inst = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
      if (ios && !inst) throw Error('No iPhone, primeiro adicione à Tela de Início e abra pelo ícone.');
      if (!('PushManager' in window) || !('serviceWorker' in navigator)) throw Error('Este navegador não recebe avisos.');
      if (await Notification.requestPermission() != 'granted') throw Error('Os avisos estão bloqueados nas configurações do aparelho.');
      const g = await navigator.serviceWorker.ready, r = await fetch(URL_ + '/functions/v1/avisar', { headers: { apikey: CHAVE } }), { chave: k } = await r.json();
      const b = Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
      const s = await g.pushManager.getSubscription() || await g.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b }), j = s.toJSON();
      const { error } = await sb.from('aparelhos').upsert({ endpoint: s.endpoint, p: S.p, chaves: j.keys }); if (error) throw Error('Não consegui ativar. Tente de novo.');
    }
  };
})();
