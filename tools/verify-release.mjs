import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {PROJECT,NOTICE_FILES,walk,sourceFiles,sha256,assertReference,verifyModelReferences} from './release-files.mjs';

export async function verifyBuiltFiles(dist){
 const files=await walk(dist),index=await fs.readFile(path.join(dist,'index.html'),'utf8');let imports=0;
 if(files.some(f=>/(?:^|\/)(?:src|tools|node_modules|work|\.git|\.env)(?:\/|$)|\.map$|demo-qa/.test(f)))throw new Error('Development files leaked into browser release.');
 const missing=NOTICE_FILES.filter(f=>!files.includes(f));if(missing.length)throw new Error('Missing browser notices: '+missing.join(', '));
 if(!files.includes('THIRD-PARTY-NOTICES.md')||!files.includes('.nojekyll'))throw new Error('Build must contain dependency notices and .nojekyll.');
 for(const match of index.matchAll(/(?:src|href)=["']([^"']+)["']/g))await assertReference(dist,'index.html',match[1]);
 for(const file of files.filter(f=>/\.(?:js|css)$/.test(f))){
  const text=await fs.readFile(path.join(dist,file),'utf8');
  if(/Begin QA|Begin reload inspection QA|Next marker QA|Advance contract objective|Extract contract QA|installQA|demo-qa|localhost:|127\.0\.0\.1:/.test(text))throw new Error('QA or local development controls leaked into '+file);
  const patterns=file.endsWith('.js')?[/\bfrom\s*["']([^"']+)["']/g,/\bimport\s*\(?\s*["']([^"']+)["']/g]:[/url\(\s*["']?([^"')]+)["']?\s*\)/g];
  for(const pattern of patterns)for(const match of text.matchAll(pattern)){
   const url=match[1];if(url.startsWith('.')||url.startsWith('/')||url.startsWith('data:')){await assertReference(dist,file,url);imports++;}
  }
 }
 return {files:files.length,imports,bytes:(await Promise.all(files.map(async f=>(await fs.stat(path.join(dist,f))).size))).reduce((a,b)=>a+b,0)};
}
export async function verifyRelease({root=PROJECT,dist=path.join(root,'dist')}={}){
 const source=await sourceFiles(root),oversized=[];let sourceBytes=0,largest={file:'',bytes:0};
 for(const file of source){const size=(await fs.stat(path.join(root,file))).size;sourceBytes+=size;if(size>largest.bytes)largest={file,bytes:size};if(size>=100*1024*1024)oversized.push(file);}
 if(oversized.length)throw new Error('GitHub 100 MiB file limit: '+oversized.join(', '));
 const required=[...NOTICE_FILES,'public/CREDITS.md','public/LICENSES/CC0-1.0.txt','public/fonts/OFL-BarlowCondensed.txt','public/weapons/CREDITS.md','public/weapons/SOURCES.json','public/people/humans/CREDITS.md','public/people/humans/source-license-notes.md','public/people/humans/skin-license.md','public/people/humans/asset-provenance.json'];
 for(const file of required)if(!source.includes(file))throw new Error('Missing source or asset license record: '+file);
 for(const [manifest,group]of [['public/weapons/SOURCES.json','entries'],['public/people/humans/asset-provenance.json','packaged']]){
  const data=JSON.parse(await fs.readFile(path.join(root,manifest),'utf8'));
  if(!data[group]?.length)throw new Error('Empty provenance: '+manifest);
  for(const entry of data[group]){
   if(!entry.file||!entry.sha256)throw new Error('Incomplete provenance in '+manifest);
   const file=path.posix.join(path.posix.dirname(manifest),entry.file),bytes=await fs.readFile(path.join(root,file));
   if(sha256(bytes)!==entry.sha256)throw new Error('Asset differs from credited provenance: '+file);
   if(group==='entries'&&(!entry.author||!entry.license||!entry.source))throw new Error('Missing asset attribution: '+file);
  }
 }
 const modelReferences=await verifyModelReferences(root,source.filter(f=>f.startsWith('public/')));
 const built=await verifyBuiltFiles(dist);
 if(built.bytes>=1_000_000_000)throw new Error('Browser build exceeds GitHub Pages 1 GB limit.');
 for(const file of NOTICE_FILES)if(sha256(await fs.readFile(path.join(root,file)))!==sha256(await fs.readFile(path.join(dist,file))))throw new Error('Stale build notice: '+file+'; rebuild before packaging.');
 return {sourceFiles:source.length,sourceBytes,largest,modelReferences,built};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await verifyRelease(),null,2));}catch(error){console.error('Release check failed: '+error.message);process.exitCode=1;}
}
