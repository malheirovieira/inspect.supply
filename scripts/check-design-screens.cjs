// node scripts/check-design-screens.cjs [pasta] — fotografa as telas a 1440px
// (Chrome local, sem banco) e confere as medidas da moldura com o design
// (docs/supply-design/README.md). Com `npm run dev` no ar, inclui o login.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const cp = require('node:child_process');
const esbuild = require('esbuild');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const root = process.cwd();
const out = path.resolve(process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'supply-design-')));
fs.mkdirSync(out, { recursive: true });
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'supply-design-build-'));

const navigation = `import {useSyncExternalStore} from 'react';
for(const name of ['pushState','replaceState']){const original=history[name].bind(history);history[name]=(...args)=>{original(...args);dispatchEvent(new Event('fixture-route'))}}
const subscribe=fn=>{addEventListener('fixture-route',fn);addEventListener('popstate',fn);return()=>{removeEventListener('fixture-route',fn);removeEventListener('popstate',fn)}};
export const usePathname=()=>useSyncExternalStore(subscribe,()=>location.pathname);
export const useSearchParams=()=>new URLSearchParams(useSyncExternalStore(subscribe,()=>location.search));
const router={push:href=>history.pushState(null,'',href),replace:href=>history.replaceState(null,'',href),back:()=>history.back(),refresh:()=>{}};
export const useRouter=()=>router;
export const useSelectedLayoutSegments=()=>[];`;
const link = `import React from 'react'; export default function Link({href,children,onClick,scroll,replace,prefetch,...props}){return <a {...props} href={href} onClick={event=>{onClick?.(event);if(!event.defaultPrevented){event.preventDefault();history.pushState(null,'',href)}}}>{children}</a>}`;
const server = `const off={error:'Sem gravações no teste'}; const none=async()=>off; export const listSavedFilters=async()=>({ok:true,data:[]}); export const saveFilter=none; export const deleteSavedFilter=none; export const updateMyProfile=none; export const listNotifications=async()=>({items:[],unread:0}); export const markNotificationRead=none; export const markAllNotificationsRead=none; export const clearNotifications=none; export const saveBusinessUnit=none; export const saveDepartment=none; export const saveProduct=none; export const inviteUser=none; export const updateUser=none; export const resetUserPassword=none; export const createDraft=none; export const saveNotes=none; export const saveItem=none; export const removeItem=none; export const deleteDraft=none; export const sendRequisition=none; export const approveRequisition=none; export const rejectRequisition=none; export const purchaseRequisition=none; export const returnRequisition=none; export const cancelRequisition=none; export const changeForecast=none; export const reopenRequisition=none; export const registerReceipt=none; export const undoLastReceipt=none;export const searchProducts=async()=>[{id:'p1',code:'PRD-001',description:'Parafuso sextavado M8 x 30',unit:'UN',referencePriceCents:129},{id:'p3',code:'PRD-014',description:'Parafuso allen M6 x 20',unit:'UN',referencePriceCents:null}];`;

// Tela · tamanho do design (canvas.json) · ação antes da foto.
const SHOTS = [
  { name: '2-inicio', route: '/novidades', w: 1920, h: 945 },
  { name: '2b-inicio-completo', route: '/novidades', w: 1920, h: 2600 },
  { name: '3-agenda', route: '/agenda', w: 1440, h: 1000 },
  { name: '4-assistente', route: '/assistente', w: 1440, h: 900 },
  { name: '5-menu-gestao', route: '/fornecedores', w: 1440, h: 780, act: `document.querySelector('[data-topnav-module="gestao"]').click()` },
  { name: '6-fornecedores', route: '/fornecedores', w: 1440, h: 900 },
  { name: '7-cadastro', route: '/fornecedores', w: 1440, h: 960, frameAct: `document.querySelector('[data-new-record]').click()` },
  { name: '9-empresas', route: '/configuracoes?aba=empresas', w: 1440, h: 900 },
  { name: '9b-empresa-editar', route: '/configuracoes?aba=empresas&editar=eng', w: 1440, h: 900 },
  { name: '10-setores', route: '/configuracoes?aba=setores', w: 1440, h: 900 },
  { name: '10b-setor-editar', route: '/configuracoes?aba=setores&editar=ti', w: 1440, h: 900 },
  { name: '12-usuarios', route: '/configuracoes?aba=usuarios', w: 1440, h: 900 },
  { name: '12b-usuario-editar', route: '/configuracoes?aba=usuarios&editar=u2', w: 1440, h: 900 },
  { name: '11-produtos', route: '/estoque/produtos?status=todos', w: 1440, h: 900 },
  { name: '11b-produto-novo', route: '/estoque/produtos?editar=novo', w: 1440, h: 900 },
  { name: '13-requisicoes', route: '/compras/requisicoes?status=todos', w: 1440, h: 900 },
  { name: '13b-requisicao-nova', route: '/compras/requisicoes?editar=novo', w: 1440, h: 900 },
  { name: '13c-requisicao-rascunho', route: '/compras/requisicoes?editar=r1', w: 1440, h: 900 },
  { name: '13d-requisicao-item', route: '/compras/requisicoes?editar=r1', w: 1440, h: 1000, frameAct: `document.querySelector('[data-add-item]').click(); setTimeout(() => { const el = document.getElementById('item-search'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'para'); el.dispatchEvent(new Event('input', { bubbles: true })); }, 100)`, settle: 1200 },
  { name: '13e-requisicao-devolvida', route: '/compras/requisicoes?editar=r2', w: 1440, h: 900 },
  { name: '13f-requisicao-leitura', route: '/compras/requisicoes?editar=r3', w: 1440, h: 900 },
  { name: '13g-requisicoes-sem-permissao', route: '/compras/requisicoes?sem=1', w: 1440, h: 900 },
  { name: '14-aprovacoes', route: '/compras/aprovacoes', w: 1440, h: 900 },
  { name: '14b-aprovacao-reprovar', route: '/compras/aprovacoes?editar=r3', w: 1440, h: 900, frameAct: `document.querySelector('[data-reject]').click()` },
  { name: '14c-aprovacoes-sem-papel', route: '/compras/aprovacoes?sem=1', w: 1440, h: 900 },
  { name: '15-fila-compras', route: '/compras/fila?status=todos', w: 1440, h: 900 },
  { name: '15b-fila-comprar', route: '/compras/fila?editar=r4', w: 1440, h: 1000, frameAct: `document.querySelector('[data-buyer-action="COMPRAR"]').click()` },
  { name: '15c-fila-comprada', route: '/compras/fila?editar=r5', w: 1440, h: 900 },
  { name: '16-recebimento', route: '/logistica/recebimento?status=todos', w: 1440, h: 900 },
  { name: '16b-recebimento-parcial', route: '/logistica/recebimento?editar=r6', w: 1440, h: 900 },
  { name: '16c-recebimento-registrar', route: '/logistica/recebimento?editar=r6', w: 1440, h: 1000, frameAct: `document.querySelector('[data-receiver-action="RECEBER"]').click(); setTimeout(() => document.querySelector('[data-receive-all]').click(), 100)`, settle: 700 },
  { name: '15d-fila-previsao', route: '/compras/fila?editar=r5', w: 1440, h: 900, frameAct: `document.querySelector('[data-buyer-action="ALTERAR_PREVISAO"]').click()` },
];

const MEASURE = `(() => {
  const h = s => document.querySelector(s)?.getBoundingClientRect().height ?? null;
  const w = s => document.querySelector(s)?.getBoundingClientRect().width ?? null;
  return { topbar: h('.shell-topbar'), topnav: h('.shell-topnav'), abas: h('.shell-window__title'), aba: h('.shell-tab'), abaLargura: w('.shell-tab'), endereco: h('.shell-window__bar'), trilha: h('.shell-window__crumbs') };
})()`;
const EXPECTED = { topbar: 62, topnav: 48, abas: 36, aba: 30, abaLargura: 170, endereco: 40, trilha: 30 };


// Interação real dentro do quadro da tela (retorna a lista de falhas).
const INTERACTIONS = {
  '/agenda': `(async () => {
    const wait = () => new Promise(r => setTimeout(r, 250)); const fails = [];
    const title = () => document.querySelector('.supply-agenda__month').textContent;
    const click = label => [...document.querySelectorAll('button')].find(b => b.textContent === label || b.getAttribute('aria-label') === label).click();
    if (title() !== 'outubro de 2026') fails.push('mês inicial: ' + title());
    if (document.querySelectorAll('.supply-agenda__day').length !== 35) fails.push('outubro não tem 35 dias');
    if (document.querySelector('[aria-current="date"]')?.textContent.trim() !== '30') fails.push('hoje não marcado');
    click('Próximo mês'); await wait();
    if (title() !== 'novembro de 2026') fails.push('próximo mês: ' + title());
    click('Hoje'); await wait();
    if (title() !== 'outubro de 2026') fails.push('hoje: ' + title());
    click('Semana'); await wait();
    if (document.querySelectorAll('.supply-agenda__day').length !== 7) fails.push('semana sem 7 dias');
    click('Mês'); await wait();
    return fails;
  })()`,
  '/fornecedores': `(async () => {
    const wait = () => new Promise(r => setTimeout(r, 300)); const fails = [];
    const type = (el, value) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); };
    if (!document.body.textContent.includes('Filtre para ver os dados')) fails.push('lista deveria abrir fechada');
    document.querySelector('[data-apply-list-filter]').click(); await wait();
    if (!document.body.textContent.includes('Nenhum fornecedor encontrado')) fails.push('lupa não abriu a lista');
    document.querySelector('[data-new-record]').click(); await wait();
    const wizard = () => document.querySelector('[data-supplier-wizard]');
    if (!wizard()) return ['cadastro não abriu'];
    type(document.getElementById('fornecedor-cnpj'), '11222333000181'); await wait();
    if (document.getElementById('fornecedor-cnpj').value !== '11.222.333/0001-81') fails.push('máscara do CNPJ: ' + document.getElementById('fornecedor-cnpj').value);
    type(document.getElementById('fornecedor-razaoSocial'), 'ACME Ltda'); await wait();
    if (!wizard().textContent.includes('2 de 10 obrigatórios')) fails.push('contador de obrigatórios');
    [...wizard().querySelectorAll('button')].find(b => b.textContent.startsWith('Continuar')).click(); await wait();
    if (!wizard().textContent.includes('ETAPA 2 DE 4')) fails.push('não avançou para a etapa 2');
    wizard().querySelectorAll('.supply-wizard__step')[3].click(); await wait();
    if (!wizard().textContent.includes('ACME Ltda')) fails.push('revisão sem os dados');
    const label = [...wizard().querySelectorAll('button')].map(b => b.textContent);
    if (!label.includes('Cadastrar fornecedor')) fails.push('sem o botão final');
    return fails;
  })()`,
  '/assistente': `(async () => {
    const wait = () => new Promise(r => setTimeout(r, 200)); const fails = [];
    document.querySelector('.supply-sia__suggestions button').click(); await wait();
    if (document.querySelector('.supply-sia__composer input').value !== 'O que você consegue fazer?') fails.push('sugestão não preencheu o campo');
    document.querySelector('[aria-label="Alternar painel"]').click(); await wait();
    if (document.querySelector('.supply-sia__aside')) fails.push('painel não fechou');
    return fails;
  })()`,
};

async function main() {
  await esbuild.build({ entryPoints: [path.join(root, 'tests/browser/design.fixture.tsx')], outfile: path.join(temp, 'fixture.js'), bundle: true, platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_SUPABASE_URL': '"http://supabase.test"', 'process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY': '"teste"' }, plugins: [{ name: 'fixture-boundaries', setup(build) {
    build.onResolve({ filter: /^next\/(navigation|link)$/ }, args => ({ path: args.path, namespace: 'fixture' }));
    build.onResolve({ filter: /(notificationActions|app\/actions\/(savedFilters|profile)|estrutura-actions|usuarios-actions|produtos\/actions|requisicoes\/actions|aprovacoes\/actions|fila\/actions|recebimento\/actions)$/ }, () => ({ path: 'server', namespace: 'fixture' }));
    build.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: args.path === 'next/navigation' ? navigation : args.path === 'next/link' ? link : server, loader: 'tsx', resolveDir: root }));
  } }] });
  const tailwind = path.join(temp, 'fixture.css');
  cp.execSync(`npx tailwindcss -i app/globals.css -o "${tailwind}"`, { stdio: 'ignore' });
  const css = fs.readFileSync(tailwind, "utf8") + fs.readFileSync("app/supply-screens.css", "utf8") + fs.readFileSync("components/auth/supply/supply-auth.css", "utf8");
  const html = `<!doctype html><html lang="pt-BR"><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap"><link rel="stylesheet" href="/fixture.css"><style>:root{--font-inter:Inter}html,body,#root{height:100%;margin:0}</style></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>`;
  const web = http.createServer((req, res) => {
    if (req.url === '/fixture.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(fs.readFileSync(path.join(temp, 'fixture.js'))); return; }
    if (req.url === '/fixture.css') { res.setHeader('Content-Type', 'text/css'); res.end(css); return; }
    if (req.url === '/logo-s.png') { res.setHeader('Content-Type', 'image/png'); res.end(fs.readFileSync('public/logo-s.png')); return; }
    res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html);
  });
  await new Promise(resolve => web.listen(0, '127.0.0.1', resolve));
  const port = web.address().port;
  const chrome = cp.spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless', '--disable-gpu', '--no-first-run', '--disable-extensions', '--remote-debugging-port=0', '--user-data-dir=' + path.join(temp, 'profile'), 'about:blank'], { stdio: 'ignore' });
  let ws; const pending = new Map(); let id = 0; const errors = [];
  try {
    let debugPort; for (let n = 0; n < 100; n++) { try { debugPort = fs.readFileSync(path.join(temp, 'profile/DevToolsActivePort'), 'utf8').split('\n')[0]; break; } catch {} await wait(100); }
    if (!debugPort) throw Error('Chrome não iniciou');
    const targets = await (await fetch('http://127.0.0.1:' + debugPort + '/json/list')).json();
    ws = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
    ws.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description?.split('\n')[0] ?? 'erro');
      const task = pending.get(message.id); if (!task) return; pending.delete(message.id); clearTimeout(task.timer);
      message.error ? task.reject(Error(JSON.stringify(message.error))) : task.resolve(message.result);
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => { const next = ++id; const timer = setTimeout(() => { pending.delete(next); reject(Error('Tempo excedido: ' + method)); }, 20000); pending.set(next, { resolve, reject, timer }); ws.send(JSON.stringify({ id: next, method, params })); });
    const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.value;
    const shoot = async name => { const shot = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(shot.data, 'base64')); };
    await send('Page.enable'); await send('Runtime.enable');

    let checked = false; let failures = 0;
    for (const shot of SHOTS) {
      await send('Emulation.setDeviceMetricsOverride', { width: shot.w, height: shot.h, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: `http://127.0.0.1:${port}${shot.route}` });
      for (let n = 0; n < 40; n++) { await wait(200); if (await evaluate(`Boolean(document.querySelector('.shell-window iframe, iframe')?.contentDocument?.querySelector('[data-novidades-shell],[data-agenda],[data-assistente],[data-list-page],[data-record-dialog]'))`)) break; }
      await wait(600);
      if (shot.act) { await evaluate(shot.act); await wait(500); }
      if (shot.frameAct) { await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(shot.frameAct)})`); await wait(shot.settle ?? 500); }
      if (!checked) {
        const measures = await evaluate(MEASURE);
        for (const [key, value] of Object.entries(EXPECTED)) {
          const ok = Math.round(measures[key] ?? -1) === value;
          if (!ok) failures++;
          console.log(`${ok ? 'OK  ' : 'ERRO'} ${key}: ${measures[key]} (design ${value})`);
        }
        checked = true;
      }
      await shoot(shot.name);
      console.log('Imagem: ' + path.join(out, shot.name + '.png'));
    }
    for (const [route, script] of Object.entries(INTERACTIONS)) {
      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: `http://127.0.0.1:${port}${route}` });
      await wait(2500);
      const frame = await evaluate(`[...document.querySelectorAll('iframe')].findIndex(f => f.parentElement.dataset.workTab && !f.parentElement.hidden)`);
      const result = await send('Runtime.evaluate', { expression: `document.querySelectorAll('iframe')[${frame}].contentWindow.eval(${JSON.stringify(script)})`, awaitPromise: true, returnByValue: true });
      const fails = result.result?.value ?? ['falhou ao executar: ' + JSON.stringify(result.exceptionDetails?.exception?.description ?? result)];
      failures += fails.length;
      console.log(`${fails.length ? 'ERRO' : 'OK  '} interação ${route}${fails.length ? ': ' + fails.join('; ') : ''}`);
    }
    // Fechar a última janela: o fundo é o cinza da área de trabalho, nunca branco.
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/agenda` });
    await wait(2500);
    await evaluate(`[...document.querySelectorAll('.shell-window__btn--close')].forEach(b => b.click())`);
    await wait(1200);
    const background = await evaluate(`(() => {
      const box = document.querySelector('.shell-workspace').getBoundingClientRect();
      const point = document.elementFromPoint(box.left + 40, box.top + 40);
      const chain = [];
      for (let el = point; el && chain.length < 6; el = el.parentElement) chain.push((el.className || el.tagName) + ' = ' + getComputedStyle(el).backgroundColor);
      let el = point; let color = 'rgba(0, 0, 0, 0)';
      while (el && color === 'rgba(0, 0, 0, 0)') { color = getComputedStyle(el).backgroundColor; el = el.parentElement; }
      return { color, chain, path: location.pathname, windows: document.querySelectorAll('.shell-window:not([hidden])').length };
    })()`);
    const grayOk = background.color === 'rgb(242, 244, 244)';
    if (!grayOk) failures++;
    console.log(`${grayOk ? 'OK  ' : 'ERRO'} fundo sem janelas: ${background.color}`, grayOk ? '' : JSON.stringify(background));
    await shoot('8-sem-janelas');
    const login = await fetch('http://localhost:3100/login').then(r => r.ok).catch(() => false);
    if (login) {
      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: 'http://localhost:3100/login' });
      await wait(3000);
      await shoot('1-entrar');
      console.log('Imagem: ' + path.join(out, '1-entrar.png'));
    } else console.log('Login não fotografado: rode npm run dev.');
    if (errors.length) { console.log('Erros no navegador:', [...new Set(errors)]); failures++; }
    if (failures) process.exitCode = 1;
    try { await send('Browser.close'); } catch {}
  } finally { ws?.close(); for (const task of pending.values()) clearTimeout(task.timer); chrome.kill(); web.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
