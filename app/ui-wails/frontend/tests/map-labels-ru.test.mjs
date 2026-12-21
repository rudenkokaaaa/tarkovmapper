import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createServer} from 'node:http';
import {test} from 'node:test';
import {chromium} from 'playwright';

test('all map point labels are Russian and source identifiers never appear in cards',async t=>{
 const snapshot=JSON.parse(gunzipSync(await readFile(new URL('../../../internal/overlay/mapassets/poi.json.gz',import.meta.url))));
 const maps=Object.values(snapshot.maps);
 const categories=['extracts','transits','bosses','lootContainers','spawns','hazards','switches'];
 let exits=0;
 for(const map of maps)for(const category of categories)for(const point of map[category]||[]){
  assert.ok(point.nameRu,`${map.normalizedName}/${category}: missing Russian name`);
  assert.doesNotMatch(point.nameRu,/[a-zA-Z_]/,point.nameRu);
  if(category==='extracts')exits++;
 }
 assert.ok(exits>=147);
 const html=await readFile(new URL('../../../internal/overlay/mapassets/localmap.html',import.meta.url));
 const server=createServer((req,res)=>{
  res.setHeader('content-type','application/json');
  if(req.url==='/nexus/poi-data')res.end(JSON.stringify(snapshot));
  else if(req.url==='/nexus/task-data')res.end('{"tasks":[]}');
  else if(req.url==='/nexus/map-catalog')res.end(JSON.stringify([{name:'customs',bounds:[[-500,-500],[700,500]],rotation:0,transform:[1,0,1,0]}]));
  else{res.setHeader('content-type','text/html');res.end(html)}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());const page=await browser.newPage();
 await page.addInitScript(()=>{window.WebSocket=class{}});
 await page.goto(`http://127.0.0.1:${server.address().port}/`);
 await page.waitForFunction(()=>visiblePoints.some(p=>p.point.name==='customs_sniper_exit'));
 const labels=await page.evaluate(()=>visiblePoints.map(p=>p.label));
 for(const label of labels)assert.doesNotMatch(label,/[a-zA-Z_]/);
 assert.ok(labels.some(label=>label.includes('Проход через ЖД пути')));
 await page.evaluate(()=>showPoint(visiblePoints.find(p=>p.point.name==='customs_secret_voron_boat')));
 assert.equal(await page.locator('#poi-name').innerText(),'Лодка Контрабандистов');
 assert.doesNotMatch(await page.locator('#poi-popup').innerText(),/customs_|[a-zA-Z_]/);
 assert.equal(await page.evaluate(()=>pointName({name:'new_unknown_internal_id'},'extracts')),'Выход');
});
