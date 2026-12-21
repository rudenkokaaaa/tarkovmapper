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
  const homepage=await readFile(join(output,'index.html'),'utf8');
  for(const name of ['overlay-map','overlay-map-detail','overlay-markers','shared-raid','quest-helper','minimap']){
    assert.ok(homepage.includes(`/screens/${name}.png`),`missing real screenshot ${name}`);
    const bytes=await readFile(join(output,`screens/${name}.png`));
    assert.ok(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),`invalid PNG ${name}`);
  }
  assert.ok(homepage.includes('https://discord.gg/usVaDBzqg9'));
  assert.ok(homepage.indexOf('id="screens"')>homepage.indexOf('final-cta'),'slideshow belongs in the last page section');
  assert.ok(homepage.indexOf('id="screens"')<homepage.indexOf('</main>'),'slideshow must be above the footer');
  assert.match(homepage,/class="discord-float"/);
  assert.match(homepage,/Наш Discord/);
  const downloadWithDiscord=await readFile(join(output,'download/index.html'),'utf8');
  assert.ok(downloadWithDiscord.includes('https://discord.gg/usVaDBzqg9'));
});
