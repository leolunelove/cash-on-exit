import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {inflateRawSync} from 'node:zlib';
import {allowedSource,localReference,verifyModelReferences,NOTICE_FILES,sha256} from './release-files.mjs';
import {verifyBuiltFiles} from './verify-release.mjs';
import {writeZip,packagePlaytest,crc32} from './package-playtest.mjs';

async function write(root,name,data){await fs.mkdir(path.dirname(path.join(root,name)),{recursive:true});await fs.writeFile(path.join(root,name),data);}
async function temporary(run){const root=await fs.mkdtemp(path.join(os.tmpdir(),'playtest-release-'));try{await run(root);}finally{await fs.rm(root,{recursive:true,force:true});}}
function unzip(bytes){
 const files=new Map();let offset=0;
 while(bytes.readUInt32LE(offset)===0x04034b50){
  const length=bytes.readUInt32LE(offset+18),size=bytes.readUInt32LE(offset+22),nameLength=bytes.readUInt16LE(offset+26),extraLength=bytes.readUInt16LE(offset+28),name=bytes.subarray(offset+30,offset+30+nameLength).toString(),start=offset+30+nameLength+extraLength,data=inflateRawSync(bytes.subarray(start,start+length));
  assert.equal(data.length,size);assert.equal(crc32(data),bytes.readUInt32LE(offset+14));files.set(name,data);offset=start+length;
 }
 assert.equal(bytes.readUInt32LE(offset),0x02014b50);return files;
}
async function browserFixture(root){
 await write(root,'index.html','<script type="module" src="./assets/main.js"></script><link rel="stylesheet" href="./assets/main.css">');
 await write(root,'assets/main.js','import "./chunk.js"; export const load=()=>import("./lazy.js");');await write(root,'assets/chunk.js','export const x=1;');await write(root,'assets/lazy.js','export default 1;');
 await write(root,'assets/main.css','body{background-image:url("../tex/a.png")}');await write(root,'tex/a.png','image');
 for(const file of [...NOTICE_FILES,'THIRD-PARTY-NOTICES.md','.nojekyll'])await write(root,file,'notice');
}

test('release source selection excludes workspace artifacts and secrets but retains actual models and source notices',()=>{
 for(const name of ['src/main.js','public/rig/pistol/scene.bin','public/weapons/CREDITS.md','public/scene-night/bounce.f16z','tools/pistol-fixture.mjs','.github/workflows/playtest.yml','.gitattributes','LICENSE'])assert.equal(allowedSource(name),true,name);
 for(const name of ['node_modules/three/index.js','dist/index.html','work/weapon-research/raw.glb','release/game.zip','.env','.env.local','public/.DS_Store','src/private.key','tools/__pycache__/x.pyc'])assert.equal(allowedSource(name),false,name);
});

test('production release graph resolves nested Pages imports and rejects QA, missing chunks and absolute asset roots',async()=>temporary(async root=>{
 await browserFixture(root);const result=await verifyBuiltFiles(root);assert.equal(result.imports,3);
 await write(root,'assets/main.js','const control="Begin QA";');await assert.rejects(verifyBuiltFiles(root),/QA or local/);
 await write(root,'assets/main.js','import "./missing.js";');await assert.rejects(verifyBuiltFiles(root),/Missing asset/);
 await write(root,'assets/main.js','import "/assets/chunk.js";');await assert.rejects(verifyBuiltFiles(root),/Root-absolute/);
 await browserFixture(root);await fs.unlink(path.join(root,'LICENSE-ART'));await assert.rejects(verifyBuiltFiles(root),/Missing browser notices/);
 assert.throws(()=>localReference(root,'assets/main.js','../../outside.bin'),/escapes package/);
}));

test('glTF buffers and texture references are verified relative to their model, not the host root',async()=>temporary(async root=>{
 await write(root,'rig/scene.gltf',JSON.stringify({asset:{version:'2.0'},buffers:[{uri:'scene.bin',byteLength:4}],images:[{uri:'textures/a.png'}]}));await write(root,'rig/scene.bin',Buffer.alloc(4));await write(root,'rig/textures/a.png','texture');
 assert.equal(await verifyModelReferences(root,['rig/scene.gltf']),2);await fs.unlink(path.join(root,'rig/textures/a.png'));await assert.rejects(verifyModelReferences(root,['rig/scene.gltf']),/Missing asset/);
}));

test('ZIP output is reproducible across file order and filesystem mtime and validates every CRC',async()=>temporary(async root=>{
 const entries=[{name:'game/z.txt',data:Buffer.from('z')},{name:'game/é.txt',data:Buffer.from('unicode')},{name:'game/start.command',data:Buffer.from('#!/bin/sh\n'),executable:true}];
 await writeZip(path.join(root,'a.zip'),entries);await writeZip(path.join(root,'b.zip'),entries.reverse());const a=await fs.readFile(path.join(root,'a.zip')),b=await fs.readFile(path.join(root,'b.zip'));assert.equal(sha256(a),sha256(b));assert.equal(unzip(a).get('game/é.txt').toString(),'unicode');
 await assert.rejects(writeZip(path.join(root,'bad.zip'),[{name:'../secret',data:Buffer.from('no')}]),/Unsafe archive path/);
}));

test('source and built packages include hashes and licenses, omit development payloads and preserve the main-menu launcher route',async()=>temporary(async root=>{
 await write(root,'package.json',JSON.stringify({name:'test',playtest:{slug:'test-game',title:'Test Game',launcher:'Play Test Game.command'}}));await write(root,'src/main.js','export const x=1;');await write(root,'public/model.glb','asset');await write(root,'LICENSE','license');await write(root,'tools/playtest-server.mjs','// test server');await write(root,'Play Test Game.command','#!/bin/sh\npython3 -m http.server 5512 --bind 127.0.0.1 --directory dist\nopen http://127.0.0.1:5512/\n');
 await write(root,'work/raw/source.glb','exclude');await write(root,'node_modules/large.js','exclude');await write(root,'.env','exclude');await browserFixture(path.join(root,'dist'));
 const first=await packagePlaytest({root,verify:false}),checksums=await fs.readFile(path.join(first.out,'SHA256SUMS'),'utf8');
 const source=unzip(await fs.readFile(path.join(first.out,'test-game-source.zip'))),web=unzip(await fs.readFile(path.join(first.out,'test-game-web.zip')));
 assert.ok(source.has('test-game-source/src/main.js'));assert.ok(source.has('test-game-source/public/model.glb'));assert.ok(source.has('test-game-source/LICENSE'));assert.ok(source.has('test-game-source/Play Test Game.command'));assert.ok([...source.keys()].every(name=>!/(?:node_modules|work\/|dist\/|\.env)/.test(name)));
 assert.ok(web.has('test-game-web/serve.mjs'));const launcher=web.get('test-game-web/Play Test Game.command').toString();assert.match(launcher,/python3 -m http\.server/);assert.match(launcher,/--directory \./);assert.doesNotMatch(launcher,/\?safehouse|Quarantine|--directory dist/);
 for(const [files,prefix]of [[source,'test-game-source'],[web,'test-game-web']]){const manifest=JSON.parse(files.get(prefix+'/RELEASE-MANIFEST.json'));for(const entry of manifest.files)assert.equal(sha256(files.get(entry.path)),entry.sha256);}
 await packagePlaytest({root,verify:false});assert.equal(await fs.readFile(path.join(first.out,'SHA256SUMS'),'utf8'),checksums);
}));
