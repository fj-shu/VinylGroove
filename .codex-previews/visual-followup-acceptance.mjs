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
    console.log("clicked",expression.slice(0,90));
  };








  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const errors=[];
  ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.sessionId===sessionId&&m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);});
  const screenshot=async name=>{
    console.log('screenshot start',name);await evaluate('window.scrollTo(0,0)');await sleep(180);
    await writeFile('/Users/austin/app-dev/VinylGroove/.codex-previews/visual-followup-'+name+'.png',Buffer.from((await c('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));console.log('screenshot done',name);
  };
  const width=async (w,h=1000)=>c('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
  const navigate=async path=>{await load('Page.navigate',{url:'http://127.0.0.1:8080'+path});await until('!!document.querySelector(".record-main")');console.log('navigate',path);await evaluate('Promise.race([document.fonts.ready.then(()=>true),new Promise(r=>setTimeout(()=>r(false),5000))])');};
  const noOverflow=async label=>check(label,await evaluate('document.documentElement.scrollWidth<=window.innerWidth'));
  await c('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:8080'){
    window.__qa={contexts:[]};const Context=window.AudioContext;
    window.AudioContext=class extends Context{constructor(...args){super(...args);this.probe=this.createAnalyser();window.__qa.contexts.push(this);}createGain(){const g=super.createGain(),connect=g.connect.bind(g);g.connect=(d,...args)=>{if(d===this.destination)connect(this.probe);return connect(d,...args)};return g;}};
  }`});
  await width(1440);
  await navigate('/explore?continent=asia&country=Japan&city=Tokyo');
  await until('document.querySelectorAll(".shop-entry").length>0');
  check('Explore has the shared navigation in order and active state',await evaluate(`JSON.stringify([...document.querySelectorAll('.home-links a')].map(a=>a.textContent.trim()))===JSON.stringify(['Explore','Collection','Play','Spotify'])&&document.querySelector('.is-active')?.textContent.trim()==='Explore'`));
  check('Explore uses the desktop grid stylesheet',await evaluate(`getComputedStyle(document.querySelector('.atlas-layout')).display==='grid'`));
  check('Explore places city choices and actual shops beside the map',await evaluate(`!!document.querySelector('.atlas-sidebar .atlas-destinations')&&!!document.querySelector('.atlas-sidebar .atlas-shop-list')&&document.querySelector('.atlas-layout').children.length===2`));
  await screenshot('explore-desktop');
  await noOverflow('Explore fits desktop');
  const shopLink=`[...document.querySelectorAll('.shop-entry')].find(a=>a.textContent.includes('DragonGroove'))`;
  await click(shopLink);await until(`document.querySelector('h1')?.textContent==='DragonGroove'`);
  const recordButtons=await evaluate(`Array.from(document.querySelectorAll('.shop-page section button')).map(b=>b.getAttribute('aria-label'))`);
  check('Shop detail keeps the real record crates',recordButtons.length>0);
  await click(`document.querySelector('.shop-page section button')`);
  await until(`!!document.querySelector('[role=dialog]')`);
  check('Album preview still opens in the shared dialog',await evaluate(`document.querySelector('[role=dialog]').classList.contains('record-modal')`));
  await screenshot('album-dialog');
  await c('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await c('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
  await until(`!document.querySelector('[role=dialog]')`);
  await navigate('/collection');
  await until(`document.querySelectorAll('.collection-crate').length===1&&document.querySelectorAll('.crate-preview img').length===3`);
  check('Default Collection keeps one box and all three existing album covers',await evaluate(`document.querySelector('.crate-name').textContent==='First Crate'&&JSON.parse(localStorage.getItem('wax-universe-collection')||'null')===null`));
  check('Crate covers are staggered and the muted label is centered',await evaluate(`new Set([...document.querySelectorAll('.crate-preview')].map(e=>getComputedStyle(e).transform)).size===3&&getComputedStyle(document.querySelector('.crate-label')).textAlign==='center'&&getComputedStyle(document.querySelector('.crate-label')).backgroundImage.includes('201, 192, 174')`));
  await screenshot('collection-desktop');
  await click(`document.querySelector('.collection-crate')`);
  await until(`document.querySelectorAll('.collection-record').length===3`);
  check('Opening the box keeps three playable records',await evaluate(`document.querySelectorAll('.collection-record-art[href^="/play"]').length===3`));
  await screenshot('collection-open');
  await click(button('← All boxes'));
  await click(`document.querySelector('input[aria-label="New box name"]')`);
  await c('Input.insertText',{text:'Weekend listening'});
  await click(button('+ Box'));
  await until(`document.querySelectorAll('.collection-crate').length===2`);
  check('Creating a box preserves the existing box',await evaluate(`JSON.parse(localStorage.getItem('wax-universe-collection')).length===2`));
  const shop=await evaluate(`import('/src/lib/catalog-client.ts').then(m=>m.fetchCatalogShop('tokyo~dragongroove'))`);console.log('catalog loaded');
  const selected=shop.records.find(r=>r.title.toLowerCase()==='blonde')||shop.records[0];
  await navigate('/play?'+new URLSearchParams({record:selected.id}));
  await until(`!!document.querySelector('.record-deck')`);
  await until(`document.querySelector('.play-sleeve img')?.complete`);
  check('Play defaults to simulated audio and shows upright sleeve metadata',await evaluate(`document.querySelector('nav[aria-label="Audio source"] [aria-current=true]')?.textContent==='Simulated audio'&&document.querySelector('.sleeve-metadata')?.textContent.includes('Label')`));

  const expectedTheme=await evaluate(`import('/src/lib/album-color.ts').then(m=>{const img=document.querySelector('.play-sleeve img'),canvas=document.createElement('canvas');canvas.width=canvas.height=48;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,48,48);return m.playerTheme(m.albumColorFromPixels(ctx.getImageData(0,0,48,48).data))['--player-base']})`);
  await until(`(()=>{const numbers=s=>s.match(/[\\d.]+/g).map(Number),actual=numbers(document.querySelector('.record-player').style.getPropertyValue('--player-base')),expected=numbers(${JSON.stringify(expectedTheme)});return Math.abs(actual[0]-expected[0])<3&&Math.abs(actual[1]-expected[1])<3})()`);
  check('The simulated turntable uses the actual cover palette',true);
  await sleep(650);
  await screenshot('play-desktop');
  await click(button('Drop needle'));
  await until(`!!(${button('Lift needle')})`);
  await until(`(()=>{const c=window.__qa.contexts.at(-1);if(!c)return false;const d=new Float32Array(c.probe.fftSize);c.probe.getFloatTimeDomainData(d);return c.state==='running'&&d.some(v=>Math.abs(v)>0.001)})()`);
  const audioPower=await evaluate(`(()=>{const c=window.__qa.contexts.at(-1);const data=new Float32Array(c.probe.fftSize);c.probe.getFloatTimeDomainData(data);return {state:c.state,power:data.reduce((s,n)=>s+n*n,0)/data.length}})()`);
  console.log('audio evidence',audioPower);
  check('Simulated playback produces a live audio signal',audioPower.state==='running'&&audioPower.power>0);
  await click(button('Next'));await until(`document.querySelector('.record-track-list button[aria-current=true]')?.textContent.includes('A2')`);
  await click(button('Prev'));await until(`document.querySelector('.record-track-list button[aria-current=true]')?.textContent.includes('A1')`);
  check('Next and Prev still select the adjacent track',true);
  await click(button('Lift needle'));await until(`!!(${button('Drop needle')})`);
  await click(button('Flip to side B'));await until(`!!(${button('Flip to side A')})`);
  check('Side flip still works with the larger deck',true);

  const deck=await evaluate(`(()=>{document.querySelector('.record-deck').scrollIntoView({block:'center',behavior:'instant'});const r=document.querySelector('.record-deck').firstElementChild.getBoundingClientRect();return {x:r.x,y:r.y,scale:r.width/460}})()`);
  await c('Input.dispatchMouseEvent',{type:'mouseMoved',x:deck.x+425*deck.scale,y:deck.y+290*deck.scale});
  await c('Input.dispatchMouseEvent',{type:'mousePressed',x:deck.x+425*deck.scale,y:deck.y+290*deck.scale,button:'left',clickCount:1});
  await c('Input.dispatchMouseEvent',{type:'mouseMoved',x:deck.x+280*deck.scale,y:deck.y+315*deck.scale,button:'left',buttons:1});
  await c('Input.dispatchMouseEvent',{type:'mouseReleased',x:deck.x+280*deck.scale,y:deck.y+315*deck.scale,button:'left',clickCount:1});
  await until(`!!(${button('Lift needle')})`);
  check('Dragging the resized tonearm still cues a real position',await evaluate(`Number(document.querySelector('[role=slider]').getAttribute('aria-valuenow'))>0`));
  await evaluate(`document.querySelector('[role=slider]').focus()`);
  await c('Input.dispatchKeyEvent',{type:'keyDown',key:'Home',code:'Home'});await c('Input.dispatchKeyEvent',{type:'keyUp',key:'Home',code:'Home'});
  await until(`!!(${button('Drop needle')})`);
  await c('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight'});await c('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight'});
  await until(`!!(${button('Lift needle')})`);
  check('Tonearm keyboard controls still lift and cue',true);
  await click(`document.querySelector('[aria-label="Add to collection"]')`);await until(`!!document.querySelector('[aria-label="Add album to collection"]')`);
  await click(`[...document.querySelectorAll('[aria-label="Add album to collection"] button')].find(b=>b.textContent.includes('Weekend listening'))`);
  check('Collect adds the selected record without stopping playback',await evaluate(`JSON.parse(localStorage.getItem('wax-universe-collection')).find(b=>b.name==='Weekend listening').recordIds.includes(${JSON.stringify(selected.id)})&&!!(${button('Lift needle')})`));
  await c('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await c('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
  await click(button('Lift needle'));
  await width(390,844);await screenshot('play-mobile');await noOverflow('Play fits mobile');
  await width(320,740);await noOverflow('Play controls fit 320 pixels');check('Collect remains labelled and fits on the playback row',await evaluate(`getComputedStyle(document.querySelector('[aria-label="Add to collection"] span')).display!=='none'&&document.querySelector('.record-player-controls').getBoundingClientRect().right<=innerWidth`));
  await width(390,844);await navigate('/explore?continent=asia&country=Japan&city=Tokyo');await until('document.querySelectorAll(".shop-entry").length>0');await screenshot('explore-mobile');await noOverflow('Explore fits mobile');
  await navigate('/collection');await until(`document.querySelectorAll('.collection-crate').length===2&&document.querySelectorAll('.crate-preview img').length===4`);await screenshot('collection-mobile');await noOverflow('Collection fits mobile');
  await navigate('/spotify');await until(`!!(${button('Connect Spotify')})`);await screenshot('spotify-connect-mobile');await noOverflow('Spotify connection fits mobile');
  await click(button('Connect Spotify'));await until(`document.querySelector('[role=dialog]')?.textContent.includes('Do you have Spotify Premium?')`);
  check('Spotify Premium question remains available',true);
  await screenshot('premium-dialog-mobile');

  await c('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await c('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
  await width(768);await navigate('/explore');await until(`!!document.querySelector('.atlas-world')`);await noOverflow('World map fits tablet');check('The world map has no extra continent row and keeps six accessible regions',await evaluate(`!document.querySelector('.atlas-world-destinations')&&document.querySelectorAll('.atlas-world svg [role=button]').length===6`));
  await click(`document.querySelector('.atlas-world svg [role=button][aria-label=Asia]')`);await until(`!!document.querySelector('.atlas-destinations')`);
  await click(`[...document.querySelectorAll('.atlas-destination')].find(b=>b.textContent.includes('Japan'))`);await until(`document.querySelector('.atlas-destinations').dataset.level==='city'`);
  await click(`[...document.querySelectorAll('.atlas-destination')].find(b=>b.textContent.includes('Tokyo'))`);await until(`!!document.querySelector('.shop-entry')`);
  check('World, country and city navigation still reaches the real shop list',await evaluate(`location.search.includes('city=Tokyo')`));
  await load('Page.navigate',{url:'http://127.0.0.1:8080/'});await until(`document.querySelectorAll('.home-shelf-group:not([aria-hidden]) button').length===10`);

  check('The approved homepage still loads ten real shelf records',true);
  await width(1440,1000);await evaluate('Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,4000))])');
  const homeMetrics=await evaluate(`({header:document.querySelector('.home-navigation').getBoundingClientRect().height,title:parseFloat(getComputedStyle(document.querySelector('#home-title')).fontSize),button:document.querySelector('.home-start-digging').getBoundingClientRect().width,container:document.querySelector('.home-navigation').getBoundingClientRect().width})`);
  check('The desktop homepage uses the approved 90 percent dimensions',Math.abs(homeMetrics.header-79.2)<1&&Math.abs(homeMetrics.title-93.6)<1&&homeMetrics.container<1340&&homeMetrics.button<310);
  await screenshot('home-desktop');
  await width(390,844);check('Mobile homepage keeps independent readable sizes',await evaluate(`parseFloat(getComputedStyle(document.querySelector('#home-title')).fontSize)>=43&&document.documentElement.scrollWidth<=innerWidth`));
  await screenshot('home-mobile');
  check('No uncaught browser errors',errors.length===0);
  await writeFile('/Users/austin/app-dev/VinylGroove/.codex-previews/visual-followup-acceptance.json',JSON.stringify({checks,audioPower,errors,spotify:'Connected playback checked separately using a local fixture, no live account session.'},null,2));
} finally {ws?.close();chrome.kill('SIGTERM');}
