import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const profile = await mkdtemp(join(tmpdir(), "vinylgroove-unified-playback-cdp-"));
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
        `JSON.stringify({contexts:window.__qa?.contexts.map(c=>c.state),alerts:[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent),body:document.querySelector('main')?.innerText.slice(0,1000)})`,
      ),
    );
    throw Error("Timed out: " + expression);
  };
  const button = (text) =>
    `[...document.querySelectorAll('main button')].find(b=>b.textContent.trim()===${JSON.stringify(text)})`;
  const click = async (expression) => {
    await until(`!!(${expression}) && !(${expression}).disabled`);
    const rect = await evaluate(
      `(()=>{const e=${expression};e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`,
    );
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
  const key = async (key) => {
    await evaluate(`document.querySelector('[role="slider"]').focus()`);
    await c("Input.dispatchKeyEvent", { type: "keyDown", key });
    await c("Input.dispatchKeyEvent", { type: "keyUp", key });
  };
  const alerts = () =>
    evaluate(`[...document.querySelectorAll('[role="alert"]')].map(e=>e.textContent)`);
  const energy = () =>
    evaluate(
      `(()=>{const ctx=__qa.contexts.at(-1);if(!ctx||ctx.state==='closed')return 0;const samples=new Float32Array(ctx.probe.fftSize);ctx.probe.getFloatTimeDomainData(samples);return Math.sqrt(samples.reduce((s,x)=>s+x*x,0)/samples.length)})()`,
    );
  const ensureAlbum = async () => {
    await until(
      `!!(${button("Search")}) || !!(${button("Drop needle")}) || !!(${button("Lift needle")})`,
    );
    if (!(await evaluate(`!!(${button("Drop needle")}) || !!(${button("Lift needle")})`))) {
      const input = 'document.getElementById("spotify-album-search")';
      await evaluate(`${input}.focus()`);
      await c("Input.insertText", { text: "Browser test album" });
      await click(button("Search"));
      await click(
        `[...document.querySelectorAll('main button')].find(b=>b.textContent.includes('Use this edition')||b.textContent.includes('Play album'))`,
      );
    }
    await until(`!!(${button("Drop needle")}) || !!(${button("Lift needle")})`);
    await new Promise((r) => setTimeout(r, 700));
    if (!(await evaluate(`__qa.current.state?.paused===false`))) await click(button("Drop needle"));
    await until(`!!(${button("Lift needle")}) && !(${button("Lift needle")}).disabled`);
  };

  const fixture = await readFile(
    "/Users/austin/app-dev/VinylGroove/.codex-previews/spotify-browser-fixture.js",
    "utf8",
  );
  const source = fixture
    .replace("images:[]", "images:[{url:'http://127.0.0.1:8080/covers/dragongroove/blonde.jpg'}]")
    .replace(
      "qa.events.push({event:'api',path,method:",
      "qa.events.push({event:'api',path,query:url.searchParams.get('q'),method:",
    )
    .replace(
      "albums:{items:[album],next:null}",
      "albums:{items:[album],next:'https://api.spotify.com/v1/search?offset=10'}",
    );
  await c("Page.addScriptToEvaluateOnNewDocument", { source });
  await c("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await load("Page.navigate", { url: "http://127.0.0.1:8080/spotify" });
  const region = `document.querySelector('[aria-label="Recommended"]')`;
  const results = `document.querySelector('[aria-label="Spotify album search results"]')`;
  const playAlbum = `[...document.querySelectorAll('[aria-label="Spotify album search results"] button')].find(b=>b.textContent.includes('Play album'))`;
  const spotifyNav = `document.querySelector('header a[href="/spotify"]')`;
  const saved = "spotify." + "a".repeat(22);
  await until(
    `document.querySelector('h1')?.textContent==='Spotify'&&document.querySelector('main').textContent.includes('Connected')&&!!${region}`,
  );
  check(
    "Spotify browse does not create a playback device or show a turntable",
    await evaluate(
      `__qa.sequence===0&&!document.querySelector('[role="slider"]')&&!document.querySelector('[aria-label="Flip sleeve"]')&&!document.querySelector('main').textContent.includes('Reconnect turntable')`,
    ),
  );
  await evaluate(`document.getElementById('spotify-album-search').focus()`);
  await c("Input.insertText", { text: "Browser test album" });
  await click(button("Search"));
  await until(`!!(${playAlbum})&&!!(${button("More results")})`);
  check(
    "Search works without starting the SDK",
    await evaluate(`__qa.sequence===0&&__qa.events.filter(e=>e.path==='/search').length===1`),
  );
  check(
    "Recommendations stay below search results and pagination",
    await evaluate(
      `!!(${results}.compareDocumentPosition(${region})&Node.DOCUMENT_POSITION_FOLLOWING)&&!!((${button("More results")}).compareDocumentPosition(${region})&Node.DOCUMENT_POSITION_FOLLOWING)`,
    ),
  );
  const collectionBefore = await evaluate(`localStorage.getItem('wax-universe-collection')`);
  const screenshot = async (name) => {
    const s = await c("Page.captureScreenshot", { format: "png" });
    await writeFile(
      "/Users/austin/app-dev/VinylGroove/.codex-previews/" + name,
      Buffer.from(s.data, "base64"),
    );
  };
  await screenshot("spotify-unified-search.png");
  await click(playAlbum);
  await until(
    `location.pathname==='/play'&&document.querySelector('h1')?.textContent==='Browser test album'&&!!(${button("Drop needle")})&&!(${button("Drop needle")}).disabled`,
  );
  check(
    "Choosing an exact edition opens Play with Spotify selected",
    await evaluate(
      `new URLSearchParams(location.search).get('record')===${JSON.stringify(saved)}&&new URLSearchParams(location.search).get('source')==='spotify'&&document.querySelector('[aria-label="Audio source"] a[aria-current]').textContent==='Spotify'`,
    ),
  );
  check(
    "Opening Play caches metadata without adding the album to Collection",
    await evaluate(
      `localStorage.getItem('wax-universe-collection')===${JSON.stringify(collectionBefore)}&&!!JSON.parse(localStorage.getItem('vinylgroove.spotify.collection.v1'))[${JSON.stringify(saved)}]`,
    ),
  );
  check(
    "Only Play initializes the single SDK player and waits for a needle drop",
    await evaluate(`__qa.sequence===1&&!__qa.events.some(e=>e.path==='/me/player/play')`),
  );
  await click(button("Drop needle"));
  await until(`__qa.current.state?.paused===false&&!!(${button("Lift needle")})`);
  check(
    "Play starts Spotify through the existing activation and side queue",
    await evaluate(
      `__qa.active===__qa.current.id&&__qa.current.state.track_window.current_track.name==='Browser song 1'`,
    ),
  );
  await click(button("Next"));
  await until(`__qa.current.state.track_window.current_track.name==='Browser song 2'`);
  await click(button("Prev"));
  await until(`__qa.current.state.track_window.current_track.name==='Browser song 1'`);
  check("Next and Prev remain functional on Play", true);
  await key("ArrowRight");
  await until("__qa.current.state.position>0");
  check("The shared tonearm still seeks Spotify playback", true);
  const sleeve = `document.querySelector('[aria-label="Flip sleeve"]')`;
  const back = await evaluate(`${sleeve}.getAttribute('aria-pressed')`);
  await click(sleeve);
  await until(`${sleeve}.getAttribute('aria-pressed')!==${JSON.stringify(back)}`);
  check("The shared sleeve still flips manually", true);
  const collect = `document.querySelector('[aria-label="Add to collection"]')`;
  check(
    "Collect remains directly after Next",
    await evaluate(`(${button("Next")}).nextElementSibling===${collect}`),
  );
  await click(collect);
  await click(`document.querySelector('[aria-label="Add album to collection"] button')`);
  await until(
    `JSON.parse(localStorage.getItem('wax-universe-collection')).some(b=>b.recordIds.includes(${JSON.stringify(saved)}))`,
  );
  check("Collect explicitly saves the searched edition to a box", true);
  await c("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape" });
  await c("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape" });
  await click(button("Lift needle"));
  await until("__qa.current.state.paused");
  await evaluate("window.scrollTo(0,0)");
  await new Promise((r) => setTimeout(r, 350));
  await screenshot("spotify-unified-play.png");
  await click(spotifyNav);
  await until(
    `document.querySelector('h1')?.textContent==='Spotify'&&!!(${playAlbum})&&!!(${button("More results")})`,
  );
  check(
    "Returning to Spotify restores the query, results and pagination without searching again",
    await evaluate(
      `document.getElementById('spotify-album-search').value==='Browser test album'&&__qa.events.filter(e=>e.path==='/search').length===1`,
    ),
  );
  check(
    "Spotify browse stays free of a player and leaves the prior session paused",
    await evaluate(
      `__qa.sequence===1&&__qa.current.state.paused&&!document.querySelector('[role="slider"]')`,
    ),
  );
  await click(playAlbum);
  await until(
    `document.querySelector('h1')?.textContent==='Browser test album'&&!!(${button("Drop needle")})&&!(${button("Drop needle")}).disabled`,
  );
  check(
    "Opening the result again reuses the existing SDK device",
    await evaluate("__qa.sequence===1"),
  );
  await load("Page.reload");
  await until(
    `document.querySelector('h1')?.textContent==='Browser test album'&&!!(${button("Drop needle")})&&!(${button("Drop needle")}).disabled`,
  );
  check(
    "Refreshing Play restores the exact Spotify edition without a new search",
    await evaluate(
      `new URLSearchParams(location.search).get('record')===${JSON.stringify(saved)}&&__qa.events.every(e=>e.path!=='/search')&&__qa.sequence===1`,
    ),
  );
  await click(button("Drop needle"));
  await until("__qa.current.state?.paused===false");
  check("Spotify can play again after a refresh", true);
  const demo = `document.querySelector('[aria-label="Audio source"] a[href*="source=demo"]')`;
  await click(demo);
  await until(
    `document.querySelector('[aria-label="Audio source"] a[aria-current]')?.textContent==='Simulated audio'&&!!document.querySelector('[role="slider"]')`,
  );
  await key("ArrowRight");
  await until(`__qa.contexts.some(ctx=>ctx.state==='running')`);
  await new Promise((r) => setTimeout(r, 300));
  check("Simulated audio remains functional after leaving Spotify", (await energy()) > 0.0001);
  const spotifySource = `document.querySelector('[aria-label="Audio source"] a[href*="source=spotify"]')`;
  await click(spotifySource);
  await until(`!!(${button("Drop needle")})&&!(${button("Drop needle")}).disabled`);
  check(
    "Switching back to Spotify restores the edition and reuses the device",
    await evaluate(`__qa.sequence===1&&__qa.events.every(e=>e.path!=='/search')`),
  );
  await click(button("Drop needle"));
  await until("__qa.current.state?.paused===false");
  check("Spotify playback resumes after switching audio sources", true);
  for (const width of [390, 320]) {
    await c("Emulation.setDeviceMetricsOverride", {
      width,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await evaluate("window.scrollTo(0,0)");
    await new Promise((r) => setTimeout(r, 350));
    check(
      `Play fits the ${width}px viewport`,
      await evaluate("document.documentElement.scrollWidth<=innerWidth"),
    );
    if (width === 390) await screenshot("spotify-unified-play-mobile.png");
  }
  await c("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await click(spotifyNav);
  await until(`document.querySelector('h1')?.textContent==='Spotify'&&!!${region}`);
  await click(`${region}.querySelector('button')`);
  await until(`__qa.events.some(e=>e.path==='/search')&&!!(${playAlbum})`);
  check(
    "Recommendation covers still search without creating another player",
    await evaluate(`__qa.sequence===1&&!document.querySelector('[role="slider"]')`),
  );
  await load("Page.navigate", { url: "http://127.0.0.1:8080/play?record=dragongroove.blonde" });
  await until(
    `document.querySelector('h1')?.textContent==='Blonde'&&!!document.querySelector('[role="slider"]')`,
  );
  check(
    "An existing Explore or Collection record still defaults to simulated audio",
    await evaluate(
      `document.querySelector('[aria-label="Audio source"] a[aria-current]')?.textContent==='Simulated audio'`,
    ),
  );
  await click(spotifySource);
  await until(
    `!!(${button("Search")})&&!!document.querySelector('[aria-label="Spotify album search results"] button')`,
  );
  await click(`document.querySelector('[aria-label="Spotify album search results"] button')`);
  await until(`!!(${button("Lift needle")})&&__qa.current.state?.paused===false`);
  check(
    "Existing catalog records can still select an edition and play through Play",
    await evaluate(`new URLSearchParams(location.search).get('record')==='dragongroove.blonde'`),
  );
  check("No visible playback error remains", (await alerts()).length === 0);
  await writeFile(
    "/Users/austin/app-dev/VinylGroove/.codex-previews/spotify-unified-playback-acceptance.json",
    JSON.stringify(
      {
        spotifyBackend: "mocked API and SDK",
        simulation: "real Web Audio, measured output",
        checks,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  ws?.close();
  chrome.kill();
}
