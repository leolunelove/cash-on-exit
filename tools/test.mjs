import {readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {PROJECT} from './release-files.mjs';
const files=(await readdir(new URL('.',import.meta.url))).filter(name=>name.endsWith('-check.mjs')).sort().map(name=>'tools/'+name);
const child=spawn(process.execPath,['--test','--test-concurrency=2',...files],{cwd:PROJECT,stdio:'inherit'});
child.on('error',error=>{console.error(error);process.exitCode=1;});child.on('exit',code=>{process.exitCode=code??1;});
