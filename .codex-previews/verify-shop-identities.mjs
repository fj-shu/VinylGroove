import ts from 'typescript';
import {readFile, writeFile} from 'node:fs/promises';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const moduleUrl=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const compile=async(file,replacements={})=>{
 let source=await readFile(file,'utf8');
 for(const [from,to] of Object.entries(replacements))source=source.replaceAll(from,to);
 const output=ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}});
 const errors=output.diagnostics?.filter(d=>d.category===ts.DiagnosticCategory.Error)??[];
 if(errors.length)throw Error(file+': '+ts.flattenDiagnosticMessageText(errors[0].messageText,' '));
 return moduleUrl(output.outputText.replaceAll('"react/jsx-runtime"',JSON.stringify(import.meta.resolve('react/jsx-runtime'))));
};
try {
 const dragonUrl=await compile('src/lib/dragon-groove.ts');
 const recordsUrl=await compile('src/lib/records.ts',{'"./dragon-groove"':JSON.stringify(dragonUrl)});
 const {WORLD,storesFor}=await import(recordsUrl);
 const identityUrl=await compile('src/lib/shop-identity.ts');
 const {shopIdentity}=await import(identityUrl);
 const componentUrl=await compile('src/components/RecordShopIcon.tsx',{'"@/lib/shop-identity"':JSON.stringify(identityUrl)});
 const {RecordShopIcon}=await import(componentUrl);
 const names=[...new Set(WORLD.flatMap(c=>c.countries.flatMap(co=>co.cities.flatMap(city=>storesFor(co.name,city).map(s=>s.name)))))];
 const marks=names.map(name=>({name,...shopIdentity(name),svg:renderToStaticMarkup(createElement(RecordShopIcon,{name}))}));
 const fallback=marks.filter(m=>m.motif==='monogram');
 const uniqueGraphics=new Set(marks.map(m=>m.svg)).size;
 console.log(JSON.stringify({shopNames:names.length,motifs:[...new Set(marks.map(m=>m.motif))],distinctGraphics:uniqueGraphics,unmatchedNames:fallback.map(m=>m.name)}));
 if(fallback.length||uniqueGraphics!==names.length)throw Error('Shop identity coverage is incomplete');
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const order=['dragon','crate','needle','wax','low-fi','echo','static','dusty','side-b','spin','groove'];
 const selected=order.map(motif=>marks.find(mark=>mark.motif===motif));
 const tiles=selected.map(m=>`<div class="tile">${m.svg}<span>${esc(m.name)}</span></div>`).join('\n');
 const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Record shop identities</title><style>html{background:#21150f;color:#f0d9b3}body{margin:0;padding:24px;font-family:ui-sans-serif,system-ui}h1{font:700 22px ui-monospace,monospace;margin:0 0 20px}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.tile{display:flex;align-items:center;gap:16px;min-height:96px;padding:16px;background:#332117;border:1px solid #604737;border-radius:10px}.tile svg{width:72px;height:72px;flex-shrink:0;color:#2b211b}.tile span{font-size:15px;line-height:1.5;font-weight:600;overflow-wrap:anywhere}:root{--font-display:ui-monospace,monospace}@media(max-width:650px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}</style><h1>Record shop identities</h1><div class="grid">${tiles}</div></html>`;
 await writeFile('.codex-previews/name-based-shop-icons.html',html);
 await writeFile('.codex-previews/shop-identity-coverage.json',JSON.stringify(marks.map(({svg,...mark})=>mark),null,2));
} catch(error) {console.error(String(error.message).slice(0,500));process.exitCode=1;}
