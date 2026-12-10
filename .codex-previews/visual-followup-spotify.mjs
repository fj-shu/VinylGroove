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
  };








  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const screenshot=async name=>{await evaluate('window.scrollTo(0,0)');await sleep(180);await writeFile('/Users/austin/app-dev/VinylGroove/.codex-previews/visual-followup-'+name+'.png',Buffer.from((await c('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));};
  const width=async w=>c('Emulation.setDeviceMetricsOverride',{width:w,height:1000,deviceScaleFactor:1,mobile:false});
  await width(1440);await load('Page.navigate',{url:'http://127.0.0.1:8080/spotify'});
  await until(`!!(${button('Connect Spotify')})`);
  const shop=await evaluate(`import('/src/lib/catalog-client.ts').then(m=>m.fetchCatalogShop('tokyo~dragongroove'))`);
  const chosen=shop.records.slice(0,10);
  const seed=chosen.map((r,i)=>({id:'abcdefghij'[i].repeat(22),uri:'spotify:album:'+'abcdefghij'[i].repeat(22),name:r.title,artists:[{name:r.artist}],images:r.catalog?.artworkUrl?[{url:new URL(r.catalog.artworkUrl,'http://127.0.0.1:8080').href}]:r.artworkUrl?[{url:new URL(r.artworkUrl,'http://127.0.0.1:8080').href}]:[],release_date:String(r.year)+'-01-01',total_tracks:[...r.sides.A,...r.sides.B].length,label:r.label,tracks:{items:[...r.sides.A,...r.sides.B].map((t,n)=>({id:String(n+1),uri:'spotify:track:'+String(n+1),name:t.title,duration_ms:t.seconds*1000})),next:null}}));
  console.log('album fixtures',JSON.stringify(seed.map(a=>({name:a.name,images:a.images}))));
  let fixture=await readFile('/Users/austin/app-dev/VinylGroove/.codex-previews/spotify-browser-fixture.js','utf8');
  fixture=fixture.replace(/  const tracks = .*\n  const album = .*\n/,`  const albums=${JSON.stringify(seed)};\n  const album=albums[0];\n  const tracks=album.tracks.items;\n`);
  fixture=fixture.replace("items:[album],next:null", "items:albums,next:null");
  await c('Page.addScriptToEvaluateOnNewDocument',{source:fixture});
  await load('Page.reload');
  await until(`!!(${button('Search')})`);
  check('Connected Spotify uses the new compact heading',await evaluate(`!!document.querySelector('.spotify-page-heading .spotify-connection')&&!document.querySelector('.record-deck')`));
  await click(`document.querySelector('#spotify-album-search')`);await c('Input.insertText',{text:'Albums'});await click(button('Search'));
  await until(`document.querySelectorAll('.spotify-result').length===${seed.length}`);
  await evaluate('Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,4000))])');
  check('Search results show only covers and preserve accessible album names',await evaluate(`!document.querySelector('.spotify-result-copy')&&!document.querySelector('.spotify-result-action')&&[...document.querySelectorAll('.spotify-result')].every(b=>!b.innerText.trim()&&b.getAttribute('aria-label').includes(' by ')&&b.querySelector('img'))`));
  check('Desktop album wall has six columns',await evaluate(`getComputedStyle(document.querySelector('.spotify-album-results')).gridTemplateColumns.split(' ').length===6`));
  await until(`!!document.querySelector('[aria-label="Recommended"] button')`);
  check('Recommended stays below all search results with covers only',await evaluate(`(()=>{const results=document.querySelector('.spotify-album-results'),rec=document.querySelector('[aria-label="Recommended"]');return !!rec&&(results.compareDocumentPosition(rec)&Node.DOCUMENT_POSITION_FOLLOWING)&&!rec.querySelector('button').innerText.trim()})()`));
  await screenshot('spotify-desktop');
  await width(390);await screenshot('spotify-mobile');check('Mobile album wall has two columns',await evaluate(`getComputedStyle(document.querySelector('.spotify-album-results')).gridTemplateColumns.split(' ').length===2`));
  check('Spotify search fits mobile',await evaluate('document.documentElement.scrollWidth<=innerWidth'));
  await width(320);check('Spotify search fits 320 pixels',await evaluate('document.documentElement.scrollWidth<=innerWidth'));
  await width(1440);
  await click(`document.querySelector('.spotify-result')`);
  await until(`location.pathname==='/play'&&!!document.querySelector('[aria-label="Spotify vinyl player"]')`);
  await until(`!!(${button('Drop needle')})`);
  await click(button('Drop needle'));
  await until(`!!(${button('Lift needle')})`);
  console.log('play evidence',await evaluate(`({source:document.querySelector('[aria-label="Audio source"] [aria-current]')?.textContent,events:__qa.events})`));
  check('A search result opens the shared Play page and its selected Spotify edition can play',await evaluate(`document.querySelector('[aria-label="Audio source"] [aria-current]')?.textContent==='Spotify'&&__qa.events.some(e=>e.path==='/me/player/play')`));

  const expectedTheme=await evaluate(`import('/src/lib/album-color.ts').then(m=>{const img=document.querySelector('.play-sleeve img'),canvas=document.createElement('canvas');canvas.width=canvas.height=48;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,48,48);return m.playerTheme(m.albumColorFromPixels(ctx.getImageData(0,0,48,48).data))['--player-base']})`);
  await until(`document.querySelector('.record-player').style.getPropertyValue('--player-base')===${JSON.stringify(expectedTheme)}`);
  check('Spotify turntable takes its color from the selected cover',true);
  await screenshot('spotify-play-desktop');
  const created=await evaluate(`__qa.events.filter(e=>e.event==='create').length`);
  await click(button('Next'));await until(`document.querySelector('.record-track-list button[aria-current=true]')?.textContent.includes('A2')`);
  await click(button('Lift needle'));await until(`!!(${button('Drop needle')})`);
  await click(button('Drop needle'));await until(`!!(${button('Lift needle')})`);
  check('Spotify Next, lift and drop still control playback',true);
  await click(`document.querySelector('[aria-label="Audio source"] a[href*="source=demo"]')`);await until(`!!document.querySelector('.record-deck')&&!document.querySelector('[aria-label="Spotify vinyl player"]')`);
  check('Switching to simulated audio pauses the Spotify fixture',await evaluate(`__qa.events.some(e=>e.event==='pause')`));
  await click(`document.querySelector('[aria-label="Audio source"] a[href*="source=spotify"]')`);await until(`!!document.querySelector('[aria-label="Spotify vinyl player"]')`);
  check('Switching audio sources reuses the browser player session',created===await evaluate(`__qa.events.filter(e=>e.event==='create').length`));
  await writeFile('/Users/austin/app-dev/VinylGroove/.codex-previews/visual-followup-spotify-acceptance.json',JSON.stringify({checks,validation:'Local Spotify API and SDK fixture only; real public catalog metadata, no live Spotify login or music output verified.'},null,2));
} finally {ws?.close();chrome.kill('SIGTERM');}
