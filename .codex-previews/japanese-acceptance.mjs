import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
        `JSON.stringify({contexts:window.__qa?.contexts.map(c=>c.state),fiber:window.qaFiber?.(),events:window.__qa?.events,alerts:[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent),body:document.querySelector('main')?.innerText.slice(0,1000),lang:document.documentElement.lang,cookie:document.cookie,buttons:[...document.querySelectorAll('.language-switch button')].map(b=>({text:b.textContent,pressed:b.getAttribute('aria-pressed')}))})`,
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
    const rect=await evaluate(`(()=>{const e=${expression};const r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;const hit=document.elementFromPoint(x,y);if(!e.contains(hit))throw Error('Click target obscured: '+hit?.outerHTML.slice(0,150));return {x,y}})()`);
    await c('Input.dispatchMouseEvent',{type:'mouseMoved',...rect});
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









  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const errors=[];ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.sessionId===sessionId&&m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);});
  await c('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:8080'){window.__qa={contexts:[]};const Context=window.AudioContext;window.AudioContext=class extends Context{constructor(...args){super(...args);this.probe=this.createAnalyser();window.__qa.contexts.push(this);}createGain(){const g=super.createGain(),connect=g.connect.bind(g);g.connect=(d,...args)=>{if(d===this.destination)connect(this.probe);return connect(d,...args)};return g;}};}`});
  const width=async(w,h=1000)=>c('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
  const screenshot=async name=>{await evaluate('window.scrollTo(0,0)');await sleep(180);await writeFile('/Users/austin/app-dev/VinylGroove/.codex-previews/japanese-'+name+'.png',Buffer.from((await c('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));};
  const language=name=>`document.querySelector('.language-switch button[lang="${name}"]')`;
  const link=to=>`document.querySelector('header a[href="${to}"]')`;
  const fits=async name=>check(name,await evaluate(`document.documentElement.scrollWidth<=innerWidth`));
  const fonts=async()=>evaluate('Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,5000))])');
  await width(1440);await load('Page.navigate',{url:'http://127.0.0.1:8080/'});await until(`!!(${language('ja')})`);await fonts();
  check('Fresh sessions default to English',await evaluate(`document.documentElement.lang==='en'&&document.querySelector('h1').textContent.includes('Your next')`));
  check('Language control sits immediately before Explore',await evaluate(`document.querySelector('.home-links').firstElementChild.classList.contains('language-switch')&&document.querySelector('.language-switch').nextElementSibling.getAttribute('href')==='/explore'`));
  await until(`document.querySelectorAll('.home-shelf-cover').length>0`);
  await click(language('ja'));await until(`document.documentElement.lang==='ja'&&document.querySelector('.home-start-digging')?.textContent==='レコードを探す'`);await fonts();
  check('Homepage and four navigation labels change to Japanese',await evaluate(`document.querySelector('h1').textContent.includes('次の一枚が')&&JSON.stringify([...document.querySelectorAll('.home-links > a')].map(a=>a.textContent.trim()))===JSON.stringify(['探す','コレクション','再生','Spotify'])`));
  await until(`document.title.includes('デジタル')`);check('Page title changes without a navigation',true);
  await screenshot('home-desktop');await fits('Japanese desktop homepage fits');
  await width(390,844);await screenshot('home-mobile');await fits('Japanese homepage and language controls fit mobile');
  await width(320,740);await fits('Japanese navigation fits 320 pixels');
  await width(1440);await click(link('/explore'));await until(`!!document.querySelector('.atlas-world')`);
  await click(`document.querySelector('.atlas-world svg [role=button][aria-label="アジア"]')`);await until(`!!document.querySelector('.atlas-destinations')`);
  await click(`[...document.querySelectorAll('.atlas-destination')].find(b=>b.textContent.includes('日本'))`);await until(`document.querySelector('.atlas-destinations')?.dataset.level==='city'`);
  await click(`[...document.querySelectorAll('.atlas-destination')].find(b=>b.textContent.includes('東京'))`);await until(`!!document.querySelector('.shop-entry')`);
  check('Localized map choices retain original route IDs and city selection',await evaluate(`location.search.includes('country=Japan')&&location.search.includes('city=Tokyo')&&document.querySelector('.atlas-destination[aria-pressed=true]').textContent.includes('東京')`));
  check('Map, genres and built-in shop introductions use Japanese',await evaluate(`document.querySelector('.shop-genres').textContent.includes('ジャズ')&&document.querySelector('.shop-vibe').textContent.includes('厳選')`));
  await screenshot('explore-desktop');
  await click(`[...document.querySelectorAll('.shop-entry')].find(a=>a.textContent.includes('DragonGroove'))`);await until(`document.querySelector('h1')?.textContent==='DragonGroove'`);
  await click(`document.querySelector('.shop-page section button')`);await until(`!!document.querySelector('[role=dialog]')`);
  check('Album details localize system copy and preserve artist and title',await evaluate(`document.querySelector('[role=dialog]').innerText.includes('レーベル')&&document.querySelector('[role=dialog]').innerText.includes('Jack Harlow')&&document.querySelector('[role=dialog]').innerText.includes('Monica')`));
  await screenshot('album-dialog');await c('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await c('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
  await click(link('/collection'));await until(`document.querySelectorAll('.crate-preview img').length===3`);
  check('Collection localizes counts and preserves saved box names',await evaluate(`document.querySelector('h1').textContent==='コレクション'&&document.querySelector('.crate-name').textContent==='First Crate'&&document.querySelector('.crate-label-meta').textContent.includes('3枚')`));
  await screenshot('collection-desktop');
  await click(`document.querySelector('.collection-crate')`);await until(`document.querySelectorAll('.collection-record').length===3`);
  const titles=await evaluate(`[...document.querySelectorAll('.collection-record h2')].map(e=>e.textContent)`);
  await click(language('en'));await until(`document.querySelector('.collection-back').textContent.includes('All boxes')`);
  check('Switching language preserves the open box and its albums',JSON.stringify(titles)===JSON.stringify(await evaluate(`[...document.querySelectorAll('.collection-record h2')].map(e=>e.textContent)`)));
  await click(language('ja'));await click(`document.querySelector('.collection-record-art')`);await until(`!!document.querySelector('.record-deck')`);await fonts();
  check('Play starts in simulated audio with Japanese controls',await evaluate(`document.querySelector('[aria-label=音源] [aria-current]')?.textContent==='デモ音源'&&!!(${button('針を落とす')})`));
  await screenshot('play-desktop');await click(button('針を落とす'));await until(`!!(${button('針を上げる')})`);
  await until(`(()=>{const ctx=__qa.contexts.at(-1);if(!ctx)return false;const d=new Float32Array(ctx.probe.fftSize);ctx.probe.getFloatTimeDomainData(d);return ctx.state==='running'&&d.some(v=>Math.abs(v)>.001)})()`);
  const before=await evaluate(`({contexts:__qa.contexts.length,position:document.querySelector('[role=slider]').getAttribute('aria-valuenow'),side:document.querySelector('[role=slider]').getAttribute('aria-valuetext')})`);
  await click(language('en'));await until(`!!(${button('Lift needle')})`);
  check('Live simulated playback survives switching to English',await evaluate(`__qa.contexts.length===${before.contexts}&&__qa.contexts.at(-1).state==='running'&&Number(document.querySelector('[role=slider]').getAttribute('aria-valuenow'))>=${Number(before.position)}`));
  await click(language('ja'));await until(`!!(${button('針を上げる')})`);await click(button('次へ'));await click(button('前へ'));await click(button('針を上げる'));await click(button('B 面に裏返す'));await until(`!!(${button('A 面に裏返す')})`);
  check('Japanese playback controls retain next, previous and side flip actions',true);
  await width(320,740);await fits('Japanese playback controls fit 320 pixels');await width(390,844);await screenshot('play-mobile');
  await click(link('/spotify'));await until(`!!(${button('Spotify に接続')})`);await screenshot('spotify-connect-mobile');
  await click(button('Spotify に接続'));await until(`!!document.querySelector('[role=dialog]')`);
  check('Premium question is Japanese and includes both original choices',await evaluate(`document.querySelector('[role=dialog]').textContent.includes('Spotify Premium を利用していますか')&&document.querySelector('[role=dialog]').textContent.includes('いいえ、デモ音源を試す')`));await screenshot('premium-mobile');
  await c('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await c('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
  await until(`!document.querySelector('[data-state=closed].fixed.inset-0')`);await width(1440);await click(`document.querySelector('footer a')`);await until(`location.pathname==='/admin/login'&&document.querySelector('main h1')?.textContent==='管理者ログイン'`);
  check('Administrator sign-in and setup guidance localize too',await evaluate(`document.querySelector('main h1').textContent==='管理者ログイン'&&!document.querySelector('main').innerText.includes('Content manager')`));
  await screenshot('admin-login');
  await load('Page.reload');await until(`!!(${language('ja')})`);check('Language choice survives reload and server rendering',await evaluate(`document.documentElement.lang==='ja'&&document.cookie.includes('vinylgroove-language=ja')`));
  await click(language('en'));await until(`document.documentElement.lang==='en'`);await load('Page.reload');await until(`!!(${language('en')})`);check('Switching back to English is persisted',await evaluate(`document.documentElement.lang==='en'&&document.querySelector('main h1').textContent==='Administrator sign in'`));
  check('No uncaught browser errors',errors.length===0);
  await writeFile('/Users/austin/app-dev/VinylGroove/.codex-previews/japanese-acceptance.json',JSON.stringify({checks,errors,spotify:'Live Spotify not used; API and SDK fixture validated separately.'},null,2));
} finally {ws?.close();chrome.kill('SIGTERM');}
