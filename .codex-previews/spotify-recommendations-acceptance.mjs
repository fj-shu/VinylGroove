import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const profile=await mkdtemp(join(tmpdir(),'vinylgroove-recommendations-cdp-'));
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--no-first-run','--no-default-browser-check','--disable-extensions','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']});
let ws;
try {
 const endpoint=await new Promise((resolve,reject)=>{let log=''; const timeout=setTimeout(()=>reject(new Error('Chrome startup timeout')),15000);chrome.stderr.on('data',b=>{log+=b.toString();const m=log.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m){clearTimeout(timeout);resolve(m[1]);}});});
 ws=new WebSocket(endpoint); await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 let loaded=0; let nextId=0; const pending=new Map();
 ws.onmessage=event=>{const value=JSON.parse(event.data);if(value.method==='Page.loadEventFired')loaded++;if(value.id){const p=pending.get(value.id);pending.delete(value.id);value.error?p.reject(new Error(JSON.stringify(value.error))):p.resolve(value.result);}};
 const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++nextId;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});
 const {targetId}=await send('Target.createTarget',{url:'about:blank'});
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
 const c=(method,params)=>send(method,params,sessionId);
 await c('Page.enable'); await c('Runtime.enable');
 const evaluate=async expression=>(await c('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
 const load=async(method,params={})=>{const previous=loaded;await c(method,params);for(let i=0;i<100;i++){if(loaded>previous)return;await new Promise(r=>setTimeout(r,100));}throw Error('Page load timeout');};

 const checks=[];
 const check=(name,passed)=>{checks.push({name,passed:!!passed});console.log(name+': '+(passed?'PASS':'FAIL'));if(!passed)throw Error(name);};
 const until=async(expression)=>{for(let n=0;n<200;n++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,100));}console.log('State:',await evaluate(`JSON.stringify({contexts:window.__qa?.contexts.map(c=>c.state),alerts:[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent),body:document.querySelector('main')?.innerText.slice(0,1000)})`));throw Error('Timed out: '+expression);};
 const button=text=>`[...document.querySelectorAll('main button')].find(b=>b.textContent.trim()===${JSON.stringify(text)})`;
 const click=async expression=>{
  await until(`!!(${expression}) && !(${expression}).disabled`);
  const rect=await evaluate(`(()=>{const e=${expression};e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await c('Input.dispatchMouseEvent',{type:'mousePressed',...rect,button:'left',clickCount:1});
  await c('Input.dispatchMouseEvent',{type:'mouseReleased',...rect,button:'left',clickCount:1});
 };
 const key=async key=>{await evaluate(`document.querySelector('[role="slider"]').focus()`);await c('Input.dispatchKeyEvent',{type:'keyDown',key});await c('Input.dispatchKeyEvent',{type:'keyUp',key});};
 const alerts=()=>evaluate(`[...document.querySelectorAll('[role="alert"]')].map(e=>e.textContent)`);
 const energy=()=>evaluate(`(()=>{const ctx=__qa.contexts.at(-1);if(!ctx||ctx.state==='closed')return 0;const samples=new Float32Array(ctx.probe.fftSize);ctx.probe.getFloatTimeDomainData(samples);return Math.sqrt(samples.reduce((s,x)=>s+x*x,0)/samples.length)})()`);
 const ensureAlbum=async()=>{
  await until(`!!(${button('Search')}) || !!(${button('Drop needle')}) || !!(${button('Lift needle')})`);
  if(!await evaluate(`!!(${button('Drop needle')}) || !!(${button('Lift needle')})`)){
   const input='document.getElementById("spotify-album-search")';
   await evaluate(`${input}.focus()`);
   await c('Input.insertText',{text:'Browser test album'});
   await click(button('Search'));
   await click(`[...document.querySelectorAll('main button')].find(b=>b.textContent.includes('Use this edition')||b.textContent.includes('Play album'))`);
  }
  await until(`!!(${button('Drop needle')}) || !!(${button('Lift needle')})`);
  await new Promise(r=>setTimeout(r,700));
  if(!await evaluate(`__qa.current.state?.paused===false`)) await click(button('Drop needle'));
  await until(`!!(${button('Lift needle')}) && !(${button('Lift needle')}).disabled`);
 };
 const fixture=await readFile('/Users/austin/app-dev/VinylGroove/.codex-previews/spotify-browser-fixture.js','utf8');
 const ids=['starter.jasmine.1','starter.love-all-serve-all.1','dragongroove.monica','dragongroove.blonde','dragongroove.modal-soul','dragongroove.happier-than-ever','dragongroove.circles-deluxe','dragongroove.kind-of-blue-legacy'];
 const seed=`if(!sessionStorage.getItem('recommended-seeded')){localStorage.setItem('wax-universe-collection',JSON.stringify([{id:'first',name:'First Crate',recordIds:${JSON.stringify(ids)}},{id:'second',name:'Favourites',recordIds:${JSON.stringify(ids)}}]));sessionStorage.setItem('recommended-seeded','true');}`;
 const source=fixture.replace('images:[]',"images:[{url:'http://127.0.0.1:8080/covers/dragongroove/blonde.jpg'}]").replace("qa.events.push({event:'api',path,method:","qa.events.push({event:'api',path,query:url.searchParams.get('q'),method:")+seed;
 await c('Page.addScriptToEvaluateOnNewDocument',{source});
 await c('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await load('Page.navigate',{url:'http://127.0.0.1:8080/spotify'});
 const region=`document.querySelector('[aria-label="Recommended"]')`;
 const results=`document.querySelector('[aria-label="Spotify album search results"]')`;
 const playAlbum=`[...document.querySelectorAll('[aria-label="Spotify album search results"] button')].find(b=>b.textContent.includes('Play album'))`;
 const covers=()=>evaluate(`[...${region}.querySelectorAll('button')].map(b=>b.getAttribute('aria-label'))`);
 await until(`!!${region}&&${region}.querySelectorAll('button').length===5&&document.querySelector('main').textContent.includes('Connected')`);
 check('Eight collected albums across duplicate boxes produce five unique recommended covers',await evaluate(`(()=>{const labels=[...${region}.querySelectorAll('button')].map(b=>b.getAttribute('aria-label'));return labels.length===5&&new Set(labels).size===5})()`));
 check('Recommended contains no visible album labels or descriptions',await evaluate(`${region}.innerText.trim()==='Recommended'`));
 check('Desktop recommendations use five columns',await evaluate(`getComputedStyle(${region}.querySelector('div')).gridTemplateColumns.split(' ').length===5`));
 const before=await covers();
 await evaluate(`document.getElementById('spotify-album-search').focus()`);await c('Input.insertText',{text:'Old typed query'});
 check('Typing leaves the random sample and order unchanged',JSON.stringify(await covers())===JSON.stringify(before));
 const label=before[0];
 const parsed=label.match(/^Search (.+) by (.+)$/);
 const expected=parsed[2]+' '+parsed[1];
 await click(`${region}.querySelector('button')`);
 await until(`__qa.events.some(e=>e.path==='/search'&&e.query===${JSON.stringify(expected)})&&!!(${playAlbum})`);
 check('A cover fills the selected artist and album and searches immediately',await evaluate(`document.getElementById('spotify-album-search').value===${JSON.stringify(expected)}`));
 check('Search shortcuts wait for an explicit edition choice before playback',await evaluate(`!__qa.events.some(e=>e.path==='/me/player/play')&&__qa.current.state===null`));
 check('Recommended appears below the search results',await evaluate(`!!(${results}.compareDocumentPosition(${region})&Node.DOCUMENT_POSITION_FOLLOWING)&&${region}.getBoundingClientRect().top>=${results}.getBoundingClientRect().bottom`));
 await evaluate(`${region}.scrollIntoView({block:'center'})`);await new Promise(r=>setTimeout(r,350));
 const shot=await c('Page.captureScreenshot',{format:'png'});await writeFile('/Users/austin/app-dev/VinylGroove/.codex-previews/spotify-recommendations-desktop.png',Buffer.from(shot.data,'base64'));
 await click(playAlbum);await until('!!__qa.current.state&&!__qa.current.state.paused');
 const pauses=await evaluate(`__qa.events.filter(e=>e.event==='pause').length`);
 await click(`${region}.querySelectorAll('button')[1]`);
 await until(`__qa.events.filter(e=>e.path==='/search').length===2`);
 check('Recommendation searches preserve the playing device and album',await evaluate(`!__qa.current.state.paused&&__qa.sequence===1&&__qa.events.filter(e=>e.event==='pause').length===${pauses}`));
 check('Playback and search results do not reshuffle recommended covers',JSON.stringify(await covers())===JSON.stringify(before));
 for(const width of [390,320]){
   await c('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
   await evaluate(`${region}.scrollIntoView({block:'center'})`);await new Promise(r=>setTimeout(r,350));
   check(`At ${width}px covers scroll horizontally without overflowing the page`,await evaluate(`(()=>{const row=${region}.querySelector('div');row.scrollLeft=row.scrollWidth;return row.scrollLeft>0&&document.documentElement.scrollWidth<=innerWidth})()`));
   if(width===390){const s=await c('Page.captureScreenshot',{format:'png'});await writeFile('/Users/austin/app-dev/VinylGroove/.codex-previews/spotify-recommendations-mobile.png',Buffer.from(s.data,'base64'));}
 }
 const saved='spotify.'+'a'.repeat(22);
 await evaluate(`localStorage.setItem('wax-universe-collection',JSON.stringify([{id:'saved',name:'Spotify finds',recordIds:[${JSON.stringify(saved)}]}]));localStorage.setItem('vinylgroove.spotify.collection.v1',JSON.stringify({[${JSON.stringify(saved)}]:{id:'a'.repeat(22),name:'Saved collection album',artists:[{name:'Saved artist'}],cover:'http://127.0.0.1:8080/covers/dragongroove/monica.jpg',releaseDate:'2026-01-01',label:'Saved label',tracks:[{name:'Saved song',durationMs:120000}]}}))`);
 await load('Page.reload');
 await until(`!!${region}&&${region}.querySelectorAll('button').length===1`);
 check('Recommendations also load albums collected directly from Spotify',await evaluate(`${region}.querySelector('button').getAttribute('aria-label')==='Search Saved collection album by Saved artist'`));
 await evaluate(`localStorage.setItem('wax-universe-collection','[]')`);
 await load('Page.reload');await until(`document.querySelector('main').textContent.includes('Connected')`);
 check('An empty Collection hides the Recommended section',await evaluate(`!${region}`));
 await writeFile('/Users/austin/app-dev/VinylGroove/.codex-previews/spotify-recommendations-acceptance.json',JSON.stringify({spotifyBackend:'mocked API and SDK',collection:'real local app catalog and isolated browser storage',checks},null,2));
} catch(error) {console.error(error.message);process.exitCode=1;} finally {ws?.close();chrome.kill();}
