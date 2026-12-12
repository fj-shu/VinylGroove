import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {createServer as createViteServer} from "vite";
import {createServer as createHttpServer} from "node:http";
const modules=await createViteServer({configFile:false,cacheDir:'/tmp/vinylgroove-leslie/fixture-module-cache',appType:'custom',server:{middlewareMode:true,watch:null}});
const {catalogSeed}=await modules.ssrLoadModule('/src/lib/catalog-seed.ts');
const seed=catalogSeed();
await modules.close();
const rows=seed.albums.map(a=>({...a,fingerprint:'fixture-'+a.id,track_key:'fixture-tracks',source_kind:'seed',source_type:null,source_id:null,ever_published:true,cached_metadata:a.metadata,expires_at:null,spotify:null}));
const shop={id:seed.shop.id,revisionId:'fixture-revision',published:true,archived:false,draft:seed.shop,albums:rows};
const fixture=createHttpServer(async(req,res)=>{let raw='';for await(const chunk of req)raw+=chunk;const {action,payload={}}=JSON.parse(raw||'{}');let out;if(action==='public_shop')out=shop;else if(action==='public_albums')out=rows.filter(a=>payload.ids.includes(a.id));else if(action==='public_shops')out={legacyManaged:true,shops:[shop]};else{res.writeHead(403);res.end('{}');return;}res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(out));});
await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
const fixtureUrl='http://127.0.0.1:'+fixture.address().port;
let devLog='';
const dev=spawn(process.execPath,['node_modules/vite/bin/vite.js','dev','--host','127.0.0.1','--port','8087'],{cwd:process.cwd(),env:{...process.env,SUPABASE_URL:fixtureUrl,SUPABASE_SERVICE_ROLE_KEY:'fixture-service-only',ADMIN_USER_ID:'fixture-admin',DISCOGS_TOKEN:'fixture-discogs'},stdio:['ignore','pipe','pipe']});
dev.stdout.on('data',b=>{devLog=(devLog+b).slice(-4000)});dev.stderr.on('data',b=>{devLog=(devLog+b).slice(-4000)});
for(let n=0;n<150;n++){try{const r=await fetch('http://127.0.0.1:8087/');if(r.ok)break;}catch{}await new Promise(r=>setTimeout(r,200));if(n===149)throw Error('Preview startup timeout: '+devLog);}

const profile = await mkdtemp(join(tmpdir(), "vinylgroove-simulated-controls-cdp-"));
const chrome = spawn(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  [
    "--headless=new",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
let ws;
try {
  const endpoint = await new Promise((resolve, reject) => {
    let log = "";
    const timeout = setTimeout(() => reject(new Error("Chrome startup timeout")), 15000);
    chrome.stderr.on("data", (b) => {
      log += b.toString();
      const m = log.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timeout);
        resolve(m[1]);
      }
    });
  });
  ws = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let loaded = 0;
  let nextId = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const value = JSON.parse(event.data);
    if (value.method === "Page.loadEventFired") loaded++;
    if (value.id) {
      const p = pending.get(value.id);
      pending.delete(value.id);
      value.error ? p.reject(new Error(JSON.stringify(value.error))) : p.resolve(value.result);
    }
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const c = (method, params) => send(method, params, sessionId);
  await c("Page.enable");
  await c("Runtime.enable");
  await c('Network.enable');
  await c("Page.bringToFront");
  const evaluate = async (expression) => {
    const r = await c("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails)
      throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const load = async (method, params = {}) => {
    const previous = loaded;
    await c(method, params);
    for (let i = 0; i < 100; i++) {
      if (loaded > previous) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw Error("Page load timeout");
  };

  const checks = [];
  const check = (name, passed) => {
    checks.push({ name, passed: !!passed });
    console.log(name + ": " + (passed ? "PASS" : "FAIL"));
    if (!passed) throw Error(name);
  };
  const until = async (expression) => {
    for (let n = 0; n < 200; n++) {
      if (await evaluate(expression)) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    console.log(
      "State:",
      await evaluate(
        `JSON.stringify({contexts:window.__qa?.contexts.map(c=>c.state),fiber:window.qaFiber?.(),events:window.__qa?.events,alerts:[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent),body:document.querySelector('main')?.innerText.slice(0,1000)})`,
      ),
    );
    throw Error("Timed out: " + expression);
  };
  const button = (text) =>
    `[...document.querySelectorAll('main button')].find(b=>b.textContent.trim()===${JSON.stringify(text)})`;
  const click = async (expression) => {
    await until(`!!(${expression}) && !(${expression}).disabled`);
    await evaluate(`(${expression}).scrollIntoView({block:'center',behavior:'instant'})`);
    await new Promise(r=>setTimeout(r,150));
    let rect=await evaluate(`(()=>{const e=${expression};const r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;const hit=document.elementFromPoint(x,y);if(!e.contains(hit))throw Error('Click target obscured: '+hit?.outerHTML.slice(0,150));return {x,y}})()`);
    await c('Input.dispatchMouseEvent',{type:'mouseMoved',...rect});
    await new Promise(r=>setTimeout(r,400));
    rect=await evaluate(`(()=>{const r=(${expression}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    await c("Input.dispatchMouseEvent", {
      type: "mousePressed",
      ...rect,
      button: "left",
      clickCount: 1,
    });
    await c("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      ...rect,
      button: "left",
      clickCount: 1,
    });
    console.log("clicked",expression.slice(0,90));
  };








  const albumButton=`document.querySelector('button[aria-label="風繼續吹 by 張國榮"]')`;
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const errors=[];
  ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.sessionId===sessionId&&m.method==='Network.responseReceived'&&m.params.response.status>=400&&m.params.response.url.startsWith('http://127.0.0.1:8087/'))console.log('Browser HTTP error:',m.params.response.status,m.params.response.url);});
  ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.sessionId===sessionId&&m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);});
  const screenshot=async name=>writeFile('.codex-previews/leslie-'+name+'.png',Buffer.from((await c('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
  await c('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await c('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:8087'){window.__qa={contexts:[]};const Context=window.AudioContext;window.AudioContext=class extends Context{constructor(...args){super(...args);this.probe=this.createAnalyser();window.__qa.contexts.push(this);}createGain(){const g=super.createGain(),connect=g.connect.bind(g);g.connect=(d,...args)=>{if(d===this.destination)connect(this.probe);return connect(d,...args)};return g;}};}`});
  await load('Page.navigate',{url:'http://127.0.0.1:8087/explore/store/tokyo~dragongroove'});
  await until('!!('+albumButton+')');
  await until(`Object.keys(${albumButton}).some(k=>k.startsWith('__reactProps$'))`);
  check('Rock shows the existing record followed by the new album',await evaluate(`(()=>{const section=[...document.querySelectorAll('main section')].find(e=>e.querySelector('h2')?.textContent==='Rock');return JSON.stringify([...section.querySelectorAll('button')].map(b=>b.getAttribute('aria-label')))===JSON.stringify(['Norman Fucking Rockwell! by Lana Del Rey','風繼續吹 by 張國榮']);})()`));
  await evaluate(`(${albumButton}).scrollIntoView({block:'center',behavior:'instant'})`);
  await sleep(300);await screenshot('rock-desktop');
  console.log('Hydration state',await evaluate(`({ready:document.readyState,buttonKeys:Object.keys(${albumButton}),rootKeys:Object.keys(document.getElementById('root')||{}),scripts:[...document.scripts].map(s=>s.src).filter(Boolean)})`), 'errors',errors);
  await click(albumButton);
  console.log('After click',await evaluate(`({button:(${albumButton})?.outerHTML.slice(0,500),dialogs:document.querySelectorAll('[role=dialog]').length})`), 'errors',errors);
  await until(`!!document.querySelector('[role=dialog]')`);
  check('Detail card has artist, year and label',await evaluate(`(()=>{const d=document.querySelector('[role=dialog]');return ['風繼續吹','張國榮','1983','Capital Artists / 華星唱片'].every(s=>d.innerText.includes(s));})()`));
  check('Snapshot date stays hidden',await evaluate(`!document.querySelector('[role=dialog]').innerText.includes('Static catalog snapshot')`));
  check('Official artwork loads',await evaluate(`(()=>{const img=[...document.querySelector('[role=dialog]').querySelectorAll('img')].find(i=>i.src.includes('feng-ji-xu-chui'));return img?.complete&&img.naturalWidth===1000;})()`));
  await screenshot('album-dialog');
  const collect=`document.querySelector('[role=dialog] section[aria-label="Collection"] button')`;
  await click(collect);
  await until(`JSON.stringify(localStorage.getItem('wax-universe-collection')).includes('dragongroove.feng-ji-xu-chui')`);
  check('Collect stores the stable album ID',true);
  await click(`document.querySelector('[role=dialog] a[href*="/play?"]')`);
  await until(`!![...document.querySelectorAll('main button')].find(b=>b.textContent.trim()==='Drop needle')`);
  check('Play opens the selected album in simulated audio',await evaluate(`location.search.includes('dragongroove.feng-ji-xu-chui')&&document.querySelector('main').innerText.includes('風繼續吹')`));
  await click(button('Drop needle'));
  await until(`window.__qa.contexts.some(c=>c.state==='running')`);
  await sleep(1000);
  check('Simulated audio produces a signal',await evaluate(`window.__qa.contexts.some(c=>{const bins=new Uint8Array(c.probe.frequencyBinCount);c.probe.getByteFrequencyData(bins);return bins.some(v=>v>0)})`));
  await screenshot('play-desktop');
  await c('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await sleep(200);
  check('Mobile Play fits the viewport',await evaluate('document.documentElement.scrollWidth<=innerWidth'));
  await screenshot('play-mobile');
  check('No uncaught browser errors',errors.length===0);
  await writeFile('.codex-previews/leslie-acceptance.json',JSON.stringify({fixture:'Isolated public catalog seeded with all 20 albums; no production writes or real Spotify playback.',checks,errors},null,2));
} finally {
  if(!process.exitCode)console.log('Preview log tail:',devLog.slice(-1200));
  ws?.close();
  chrome.kill('SIGTERM');
  dev.kill('SIGTERM');
  await new Promise(r=>fixture.close(r));
}
