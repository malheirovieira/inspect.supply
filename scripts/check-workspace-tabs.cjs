// node scripts/check-workspace-tabs.cjs — Chrome local, origem temporária, sem banco.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const cp = require('node:child_process');
const esbuild = require('esbuild');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const root = process.cwd();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'supply-workspace-check-'));
const navigation = `import {useSyncExternalStore} from 'react';
for(const name of ['pushState','replaceState']){const original=history[name].bind(history);history[name]=(...args)=>{original(...args);dispatchEvent(new Event('fixture-route'))}}
const subscribe=fn=>{addEventListener('fixture-route',fn);addEventListener('popstate',fn);return()=>{removeEventListener('fixture-route',fn);removeEventListener('popstate',fn)}};
export const usePathname=()=>useSyncExternalStore(subscribe,()=>location.pathname);
export const useSearchParams=()=>new URLSearchParams(useSyncExternalStore(subscribe,()=>location.search));
const router={push:href=>history.pushState(null,'',href),replace:href=>history.replaceState(null,'',href),back:()=>history.back(),refresh:()=>{}};
export const useRouter=()=>router;
// Imita uma rota interceptada de ficha (@modal/(.)produtos/[id]/editar):
// aberta por navegação interna a partir de OUTRA tela, o slot fica ativo.
export const useSelectedLayoutSegments=()=>{const p=useSyncExternalStore(subscribe,()=>location.pathname);const parts=p.split('/');const ficha=parts.length===4&&parts[1]==='produtos'&&parts[3]==='editar';return ficha&&history.state?.fixtureModal?['(.)produtos',parts[2],'editar']:[]};`;
const link = `import React from 'react'; export default function Link({href,children,onClick,scroll,replace,...props}){return <a {...props} href={href} onClick={event=>{onClick?.(event);if(!event.defaultPrevented){event.preventDefault();history[replace?'replaceState':'pushState'](props['data-stay-in-tab']!==undefined?{fixtureModal:true}:null,'',href)}}}>{children}</a>}`;
const savedFilters = `const off={error:'Sem gravações no teste'}; export const listSavedFilters=async()=>({ok:true,data:[]}); export const saveFilter=async()=>off; export const deleteSavedFilter=async()=>off;`;
async function main() {
  await esbuild.build({ entryPoints: [path.join(root, 'tests/browser/workspace.fixture.tsx')], outfile: path.join(temp, 'fixture.js'), bundle: true, platform: 'browser', jsx: 'automatic', define: {'process.env.NODE_ENV':'"production"'}, plugins: [{name:'fixture-boundaries', setup(build) {
    build.onResolve({filter:/^next\/(navigation|link)$/}, args=>({path:args.path,namespace:'fixture'}));
    build.onResolve({filter:/recrutamento\/vagas\/actions$/}, ()=>({path:'actions',namespace:'fixture'}));
    // Filtros salvos (server action): sem banco no teste — lista vazia, nada gravado.
    build.onResolve({filter:/app\/actions\/savedFilters$/}, ()=>({path:'saved-filters',namespace:'fixture'}));
    build.onLoad({filter:/.*/,namespace:'fixture'}, args=>({contents:args.path==='next/navigation'?navigation:args.path==='next/link'?link:savedFilters,loader:'tsx',resolveDir:root}));
  }}] });
  const cssDir = path.join(root,'.next/static/css');
  if(!fs.existsSync(cssDir))throw Error('Execute npm run build antes da verificação visual.');
  const css = fs.readdirSync(cssDir).filter(file=>file.endsWith('.css')).map(file=>fs.readFileSync(path.join(cssDir,file),'utf8')).join('\n');
  const server = http.createServer((req,res)=>{
    if(req.url==='/fixture-background'){setTimeout(()=>{res.end('ok')},500);return}
    if(req.url==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(temp,'fixture.js')));return}
    if(req.url==='/fixture.css'){res.setHeader('Content-Type','text/css');res.end(css);return}
    res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="pt-BR"><head><link rel="stylesheet" href="/fixture.css"><style>html,body,#root{height:100%;margin:0}.shell-topnav{flex-shrink:0}.shell-tabs{flex-shrink:0}</style></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  const chrome=cp.spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+path.join(temp,'profile'),'about:blank'],{stdio:'ignore'});
  let ws;const pending=new Map();let id=0;
  try{
    let debugPort;for(let n=0;n<100;n++){try{debugPort=fs.readFileSync(path.join(temp,'profile/DevToolsActivePort'),'utf8').split('\n')[0];break}catch{}await wait(100)}
    if(!debugPort)throw Error('Chrome não iniciou');
    const targets=await(await fetch('http://127.0.0.1:'+debugPort+'/json/list')).json();
    ws=new WebSocket(targets.find(target=>target.type==='page').webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
    ws.addEventListener('message',event=>{const message=JSON.parse(event.data);const task=pending.get(message.id);if(!task)return;pending.delete(message.id);clearTimeout(task.timer);message.error?task.reject(Error(JSON.stringify(message.error))):task.resolve(message.result)});
    const send=(method,params={})=>new Promise((resolve,reject)=>{const next=++id;const timer=setTimeout(()=>{pending.delete(next);reject(Error('Tempo excedido: '+method))},10000);pending.set(next,{resolve,reject,timer});ws.send(JSON.stringify({id:next,method,params}))});
    await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:`http://127.0.0.1:${port}/dashboard`});
    let result;for(let n=0;n<300;n++){await wait(100);const evaluated=await send('Runtime.evaluate',{expression:'window.results',returnByValue:true});if(evaluated.result?.value){result=evaluated.result.value;break}}
    console.log(JSON.stringify(result??{passed:false,error:'Verificação não terminou'},null,2));
    const screenshot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(temp,'preview.png'),Buffer.from(screenshot.data,'base64'));
    console.log('Imagem: '+path.join(temp,'preview.png'));
    if(!result?.passed)process.exitCode=1;
    try{await send('Browser.close')}catch{}
  }finally{ws?.close();for(const task of pending.values())clearTimeout(task.timer);chrome.kill();server.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
