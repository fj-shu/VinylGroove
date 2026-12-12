import {createServer as httpServer} from 'node:http';
import {createServer as viteServer} from 'vite';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
const vite=await viteServer({configFile:false,appType:'custom',server:{middlewareMode:true,watch:null}});
const {catalogSeed}=await vite.ssrLoadModule('/src/lib/catalog-seed.ts');
const seed=catalogSeed();seed.albums=seed.albums.filter(a=>a.id!=='dragongroove.feng-ji-xu-chui');seed.shop.entries=seed.shop.entries.filter(e=>e.albumId!=='dragongroove.feng-ji-xu-chui');
await vite.close();
const db=new PGlite();await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');await db.exec(await readFile('supabase/migrations/202611070001_catalog.sql','utf8'));
const rpc=async(action,payload)=>{const r=await db.query('select public.vg_catalog($1,$2::jsonb) as value',[action,JSON.stringify(payload)]);return r.rows[0].value;};
await rpc('seed',seed);
const server=httpServer(async(req,res)=>{try{let raw='';for await(const c of req)raw+=c;let out;
 if(req.url.startsWith('/auth/v1/token'))out={access_token:'fixture-only-access'};
 else if(req.url==='/auth/v1/user')out={id:'fixture-admin'};
 else if(req.url==='/rest/v1/rpc/vg_catalog'){const d=JSON.parse(raw);out=await rpc(d.action,d.payload);}
 else {res.writeHead(404);res.end('{}');return;}
 res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(out));
}catch(e){res.writeHead(500);res.end(JSON.stringify({error:e.message}));}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
console.log(JSON.stringify({fixture:'isolated Auth and PostgreSQL; no production writes',port:server.address().port,pid:process.pid}));
process.on('SIGTERM',()=>server.close(async()=>{await db.close();process.exit(0);}));
