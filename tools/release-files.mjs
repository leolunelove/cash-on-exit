import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

export const PROJECT=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
export const NOTICE_FILES=['LICENSE','LICENSE-ART','CREDITS.md','README.md','BRAND.md','GITHUB-PLAYTEST.md'];
const SOURCE_FILES=new Set(['index.html','package.json','package-lock.json','vite.config.mjs','.gitignore','.gitattributes','.nvmrc','MISSING_ASSETS.md',...NOTICE_FILES]);
const SOURCE_DIRS=new Set(['src','public','tools','.github','rebuild']);
const IGNORED=new Set(['node_modules','.git','dist','build','release','work','research','raw','__pycache__','.DS_Store']);
export const sha256=data=>createHash('sha256').update(data).digest('hex');

export function allowedSource(relative){
 const parts=relative.split('/');
 if(parts.some(p=>IGNORED.has(p)||p.startsWith('.env')||/\.(?:pem|key|log|pyc|zip|tar|gz)$/i.test(p)))return false;
 return parts.length===1?(SOURCE_FILES.has(relative)||/^Play [\w .-]+\.command$/.test(relative)):SOURCE_DIRS.has(parts[0]);
}
export async function walk(root,prefix=''){
 const entries=await fs.readdir(path.join(root,prefix),{withFileTypes:true}),files=[];
 for(const entry of entries.sort((a,b)=>a.name.localeCompare(b.name,'en'))){
  const name=prefix?prefix+'/'+entry.name:entry.name;
  if(entry.isSymbolicLink())throw new Error('Release inputs cannot be symlinks: '+name);
  if(entry.isDirectory())files.push(...await walk(root,name));else if(entry.isFile())files.push(name);
 }
 return files;
}
export async function sourceFiles(root=PROJECT){
 const files=[];
 let launcher;try{launcher=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8')).playtest?.launcher;}catch{}
 for(const name of [...SOURCE_FILES,...SOURCE_DIRS,...(launcher&&allowedSource(launcher)?[launcher]:[])].sort()){
  let stat;try{stat=await fs.stat(path.join(root,name));}catch(error){if(error.code==='ENOENT')continue;throw error;}
  if(stat.isDirectory())files.push(...(await walk(root,name)).filter(allowedSource));else if(stat.isFile()&&allowedSource(name))files.push(name);
 }
 return files.sort();
}
export function localReference(root,file,reference){
 if(/^(?:data:|blob:|https?:|#)/.test(reference))return null;
 if(reference.startsWith('/'))throw new Error('Root-absolute URL breaks project Pages: '+file+' -> '+reference);
 const target=path.resolve(root,path.dirname(file),decodeURIComponent(reference.split(/[?#]/)[0]));
 if(target!==root&&!target.startsWith(root+path.sep))throw new Error('Asset escapes package: '+file+' -> '+reference);
 return target;
}
export async function assertReference(root,file,reference){
 const target=localReference(path.resolve(root),file,reference);if(!target)return;
 try{if(!(await fs.stat(target)).isFile())throw new Error();}catch{throw new Error('Missing asset: '+file+' -> '+reference);}
}
export async function verifyModelReferences(root,files){
 let checked=0;
 for(const file of files.filter(f=>/\.(?:gltf|glb)$/i.test(f))){
  const bytes=await fs.readFile(path.join(root,file));let json;
  if(file.endsWith('.gltf'))json=JSON.parse(bytes.toString());
  else{
   if(bytes.readUInt32LE(0)!==0x46546c67)throw new Error('Invalid GLB: '+file);
   for(let offset=12;offset<bytes.length;){const length=bytes.readUInt32LE(offset),type=bytes.readUInt32LE(offset+4);if(type===0x4e4f534a)json=JSON.parse(bytes.subarray(offset+8,offset+8+length).toString().trim());offset+=8+length;}
  }
  if(!json)throw new Error('Missing glTF document: '+file);
  for(const entry of [...(json.buffers??[]),...(json.images??[])])if(entry.uri){await assertReference(root,file,entry.uri);checked++;}
 }
 return checked;
}
export async function copyNotices(root=PROJECT,dist=path.join(root,'dist')){
 await fs.mkdir(dist,{recursive:true});
 for(const file of NOTICE_FILES)await fs.copyFile(path.join(root,file),path.join(dist,file));
 await fs.writeFile(path.join(dist,'.nojekyll'),'');
}
