import assert from 'node:assert/strict';
import {test} from 'node:test';
import {build} from 'astro';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import { VERSION, FILE_NAME, SHA256 } from '../src/lib/release.ts';

test('product landing builds offline and downloads our own Windows package',async t=>{
 const output=await mkdtemp(fileURLToPath(new URL('../.product-test-',import.meta.url)));
 t.after(()=>rm(output,{recursive:true,force:true}));
 const index=await readFile(new URL('../src/pages/index.astro',import.meta.url),'utf8');
 assert.match(index,/ProductLayout/);
 assert.match(index,/Tarkov Squad Mapper/);
 assert.doesNotMatch(index,/github\.com\/ObsidianNetwork\/Tarkov-Nexus\/releases/);
 const original=globalThis.fetch;globalThis.fetch=()=>{throw new Error('Unexpected external request')};t.after(()=>{globalThis.fetch=original});
 await build({root:new URL('../',import.meta.url),outDir:output,logLevel:'silent'});
 const downloads=await readFile(join(output,'download/index.html'),'utf8');
 assert.ok(downloads.includes(`/downloads/${VERSION}/${FILE_NAME}`));
 assert.ok(downloads.includes(`https://www.virustotal.com/gui/file/${SHA256}/detection`));
});
