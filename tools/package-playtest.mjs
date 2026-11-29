import fs from 'node:fs/promises';
import path from 'node:path';
import {deflateRawSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {PROJECT,walk,sourceFiles,sha256} from './release-files.mjs';
import {verifyRelease} from './verify-release.mjs';

const crcTable=Array.from({length:256},(_,i)=>{for(let n=0;n<8;n++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0;});
export function crc32(bytes){let crc=0xffffffff;for(const b of bytes)crc=(crc>>>8)^crcTable[(crc^b)&255];return(crc^0xffffffff)>>>0;}
export function releaseSlug(value){const slug=String(value).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,70);if(!slug)throw new Error('Release name needs letters or digits.');return slug;}
// Stable UTF-8 ZIPs: sorted names, fixed timestamps, normalized permissions,
// no absolute paths, host metadata, filesystem mtimes or platform zip tools.
export async function writeZip(file,entries,{epoch=315532800}={}){
 const date=new Date(Math.max(315532800,Math.min(4354819198,Number(epoch)||315532800))*1000);
 const time=(date.getUTCHours()<<11)|(date.getUTCMinutes()<<5)|(date.getUTCSeconds()>>1),day=((date.getUTCFullYear()-1980)<<9)|((date.getUTCMonth()+1)<<5)|date.getUTCDate();
 const output=await fs.open(file,'w'),central=[];let offset=0;
 try{
  for(const entry of [...entries].sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
   if(entry.name.startsWith('/')||entry.name.includes('\\')||entry.name.split('/').includes('..'))throw new Error('Unsafe archive path: '+entry.name);
   const name=Buffer.from(entry.name),data=entry.data??await fs.readFile(entry.file),packed=deflateRawSync(data,{level:9}),crc=crc32(data),local=Buffer.alloc(30);
   local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(0x800,6);local.writeUInt16LE(8,8);local.writeUInt16LE(time,10);local.writeUInt16LE(day,12);local.writeUInt32LE(crc,14);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(name.length,26);
   await output.write(local);await output.write(name);await output.write(packed);
   const header=Buffer.alloc(46);header.writeUInt32LE(0x02014b50);header.writeUInt16LE(0x314,4);header.writeUInt16LE(20,6);header.writeUInt16LE(0x800,8);header.writeUInt16LE(8,10);header.writeUInt16LE(time,12);header.writeUInt16LE(day,14);header.writeUInt32LE(crc,16);header.writeUInt32LE(packed.length,20);header.writeUInt32LE(data.length,24);header.writeUInt16LE(name.length,28);header.writeUInt32LE(((0x8000|(entry.executable?0o755:0o644))<<16)>>>0,38);header.writeUInt32LE(offset,42);central.push(header,name);offset+=local.length+name.length+packed.length;
  }
  const directory=Buffer.concat(central);await output.write(directory);const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);await output.write(end);
 }finally{await output.close();}
}
async function manifest(entries){
 const records=[];for(const entry of entries){const data=entry.data??await fs.readFile(entry.file);records.push({path:entry.name,bytes:data.length,sha256:sha256(data)});}
 return Buffer.from(JSON.stringify({format:1,files:records.sort((a,b)=>a.path<b.path?-1:1)},null,2)+'\n');
}
export async function packagePlaytest({root=PROJECT,out=path.join(root,'release'),name,title,launcher,verify=true,epoch=process.env.SOURCE_DATE_EPOCH}={}){
 if(verify)await verifyRelease({root});
 const pkg=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8'));
 const slug=releaseSlug(name??process.env.PLAYTEST_NAME??pkg.playtest?.slug??'playtest');
 title=title??process.env.PLAYTEST_TITLE??pkg.playtest?.title??'Playtest';launcher=launcher??pkg.playtest?.launcher??'Play.command';
 if(!/^[\w .-]+\.command$/.test(launcher))throw new Error('Launcher must be a plain .command filename.');
 await fs.mkdir(out,{recursive:true});const names=[];
 for(const type of ['web','source']){
  const prefix=slug+'-'+type+'/',files=type==='source'?await sourceFiles(root):await walk(path.join(root,'dist'));
  const entries=files.map(file=>({name:prefix+file,file:path.join(root,type==='source'?'':'dist',file),executable:file.endsWith('.command')}));
  if(type==='web'){
   entries.push({name:prefix+'serve.mjs',file:path.join(root,'tools/playtest-server.mjs')});
   const launcherSource=await fs.readFile(path.join(root,pkg.playtest?.launcher??launcher),'utf8');
   if(!launcherSource.includes('--directory dist'))throw new Error('Source launcher must serve dist before adapting the built package.');
   entries.push({name:prefix+launcher,executable:true,data:Buffer.from(launcherSource.replace('--directory dist','--directory .'))});
   entries.push({name:prefix+'PLAYTEST.txt',data:Buffer.from(`${title}\n\nThis is the built browser playtest, not a native executable.\nOn macOS, open the included .command launcher. It uses Python3 to start\na localhost server and opens the main menu in your default browser.\n\nAlternatively, from this folder use either installed runtime:\n\n  python3 -m http.server 5512 --bind 127.0.0.1\n  node serve.mjs\n\nThen open http://127.0.0.1:5512/ in a desktop browser.\nDo not open index.html with file://; the models require HTTP.\nKeep the terminal open; Ctrl+C stops it.\nIf neither Python3 nor Node.js is installed, use the hosted playtest URL\nonce the project owner publishes it. The GitHub version needs neither.\n\nMouse and keyboard recommended. Saves stay in this browser's local storage.\nThe licensed assets, credits and dependency notices are included.\nThe source archive contains build tooling and automated checks.\n`)});
  }
  entries.push({name:prefix+'RELEASE-MANIFEST.json',data:await manifest(entries)});
  const name=slug+'-'+type+'.zip';await writeZip(path.join(out,name),entries,{epoch});names.push(name);
 }
 const sums=[];for(const name of names)sums.push(sha256(await fs.readFile(path.join(out,name)))+'  '+name);
 await fs.writeFile(path.join(out,'SHA256SUMS'),sums.join('\n')+'\n');return{out,archives:names};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await packagePlaytest(),null,2));}catch(error){console.error('Packaging failed: '+error.message);process.exitCode=1;}
}
