import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { gunzipSync } from 'node:zlib';

test('exit labels use the Russian game name and open the exit card', async t => {
  const html=await readFile(new URL('../../../internal/overlay/mapassets/localmap.html',import.meta.url));
  const server=createServer((req,res)=>{
    res.setHeader('content-type','application/json');
    if(req.url==='/nexus/poi-data')res.end(JSON.stringify({maps:{m:{id:'m',normalizedName:'customs',extracts:[{name:'Gate 3',nameRu:'Ворота 3',faction:'pmc',position:{x:50,y:0,z:50}}]}}}));
    else if(req.url==='/nexus/map-catalog')res.end(JSON.stringify([{name:'customs',bounds:[[0,0],[100,100]],rotation:0,transform:[1,0,1,0]}]));
    else if(req.url==='/nexus/task-data')res.end('{"tasks":[]}');
    else {res.setHeader('content-type','text/html');res.end(html)}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const browser=await chromium.launch({headless:true});t.after(()=>browser.close());const page=await browser.newPage();
  await page.addInitScript(()=>{localStorage.setItem('tarkov-map-layers-v1',JSON.stringify({extracts:true}));window.WebSocket=class{}});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(()=>visiblePoints.some(p=>p.category==='extracts'&&p.labelBounds));
  const hit=await page.evaluate(()=>visiblePoints.find(p=>p.category==='extracts'));
  assert.match(hit.label,/Ворота 3/);
  await page.mouse.click(hit.labelBounds.left+hit.labelBounds.width/2,hit.labelBounds.top+hit.labelBounds.height/2);
  await page.waitForFunction(()=>!document.getElementById('poi-popup').hidden);
  assert.equal(await page.locator('#poi-name').innerText(),'Ворота 3');
  assert.doesNotMatch(await page.locator('#poi-detail').innerText(),/Gate 3/);
});

test('selected quest draws only objectives on the matching map', async t => {
  const html = await readFile(new URL('../../../internal/overlay/mapassets/localmap.html', import.meta.url));
  const server=createServer((req,res)=>{
    res.setHeader('content-type','application/json');
    if(req.url==='/nexus/poi-data')res.end(JSON.stringify({maps:{m:{id:'m',normalizedName:'customs'}}}));
    else if(req.url==='/nexus/task-data')res.end(JSON.stringify({tasks:[{id:'q',name:'Quest',objectives:[{description:'Find',points:[{map:'m',x:10,z:20},{map:'other',x:50,z:60}]}]}]}));
    else if(req.url==='/nexus/map-catalog')res.end(JSON.stringify([{name:'customs',bounds:[[0,0],[100,100]],rotation:0,transform:[1,0,1,0]}]));
    else {res.setHeader('content-type','text/html');res.end(html)}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const browser=await chromium.launch({headless:true});t.after(()=>browser.close());const page=await browser.newPage();
  await page.addInitScript(()=>{window.WebSocket=class{constructor(){window.mockSocket=this}}});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(()=>taskCatalog.length && poiMaps.length && current);
  await page.evaluate(()=>window.mockSocket.onmessage({data:JSON.stringify({type:'selectedQuest',questId:'q'})}));
  assert.equal(await page.evaluate(()=>visiblePoints.filter(p=>p.category==='quest').length),1);
  await page.evaluate(()=>window.mockSocket.onmessage({data:JSON.stringify({type:'selectedQuest',questId:''})}));
  assert.equal(await page.evaluate(()=>visiblePoints.filter(p=>p.category==='quest').length),0);
});

test('local map restores current location and switches on a later log event', async t => {
  const html = await readFile(new URL('../../../internal/overlay/mapassets/localmap.html', import.meta.url));
  const poi = gunzipSync(await readFile(new URL('../../../internal/overlay/mapassets/poi.json.gz', import.meta.url)));
  const maps = ['customs', 'woods'].map(name => ({ name, asset: '/nexus/map-asset/' + name, bounds: name === 'woods' ? [[-1000, -1000], [1000, 1000]] : [[0, 0], [100, 100]], rotation: 0, transform: [1, 0, 1, 0], author: 'test' }));
  const server = createServer((req, res) => {
    if (req.url === '/nexus/poi-data') { res.setHeader('content-type', 'application/json'); res.end(poi); }
    else if (req.url === '/nexus/map-catalog') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(maps)); }
    else if (req.url.startsWith('/nexus/map-asset/')) { res.setHeader('content-type', 'image/svg+xml'); res.end('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="green"/></svg>'); }
    else { res.setHeader('content-type', 'text/html'); res.end(html); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.addInitScript(() => { window.WebSocket = class { constructor() { window.mockSocket = this; } }; });
  await page.goto(`http://127.0.0.1:${server.address().port}/nexus/local-map`);
  await page.waitForFunction(() => window.mockSocket);
  await page.waitForFunction(() => Array.isArray(poiMaps) && poiMaps.length > 0);
  await page.evaluate(() => window.mockSocket.onmessage({data: JSON.stringify({type: 'mapLayers', layers: {extracts: true}})}));
  await page.waitForFunction(() => layers.extracts === true);
  await page.evaluate(() => window.mockSocket.onmessage({data: JSON.stringify({type: 'fullState', currentMap: 'woods', partyPositions: {}})}));
  await page.waitForFunction(() => document.getElementById('mapSelect').value === 'woods');
  await page.waitForFunction(() => visiblePoints.length > 0);
  const exits = await page.evaluate(() => visiblePoints.filter(p => p.category === 'extracts').map(p => ({faction:p.point.faction,color:p.color})));
  assert.ok(exits.some(p => p.faction === 'scav' && p.color === '#f3a05a'));
  assert.ok(exits.some(p => p.faction === 'pmc' && p.color === '#86d99a'));
  await page.evaluate(() => { const p=visiblePoints[0]; document.getElementById('map').dispatchEvent(new MouseEvent('pointermove',{clientX:p.x,clientY:p.y,bubbles:true})); });
  assert.match(await page.locator('#map').getAttribute('title'), /Выход/);
  const marker = await page.evaluate(() => visiblePoints.find(v=>v.x>15&&v.y>50&&v.x<innerWidth-15&&v.y<innerHeight-30));
  assert.ok(marker, 'no marker inside the visible map');
  await page.mouse.click(marker.x, marker.y);
  assert.equal(await page.locator('#poi-popup').isVisible(), true);
  assert.match(await page.locator('#poi-title').innerText(), /Выход/);
  await page.evaluate(() => window.mockSocket.onmessage({data: JSON.stringify({type: 'mapChange', map: 'customs'})}));
  await page.waitForFunction(() => document.getElementById('mapSelect').value === 'customs');
  assert.equal(await page.locator('#mapSelect').inputValue(), 'customs');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Локальная карта'));
  await page.evaluate(() => {
    window.mockSocket.onmessage({data: JSON.stringify({type: 'fullState', currentMap: 'customs', selfRemoteId: 'me', partyPositions: {me: {remoteId: 'me', map: 'customs', position: {x: 50, z: 50}, rotation: 0}}})});
  });
  await page.waitForFunction(() => {
    const c = document.getElementById('map');
    const p = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data;
    return p[0] > 180 && p[1] > 170 && p[2] < 160;
  });
  const staticRedraws = await page.evaluate(() => {
    const context=document.getElementById('terrain').getContext('2d');
    const clear=context.clearRect.bind(context); window.terrainClears=0;
    context.clearRect=(...args)=>{window.terrainClears++;clear(...args)};
    window.mockSocket.onmessage({data:JSON.stringify({type:'partyPosition',data:{remoteId:'friend',map:'customs',position:{x:20,z:20}}})});
    return window.terrainClears;
  });
  assert.equal(staticRedraws,0,'position update must not redraw terrain');
  await page.goto(`http://127.0.0.1:${server.address().port}/nexus/local-map?map=woods&follow=1`);
  await page.waitForFunction(() => window.mockSocket);
  await page.evaluate(() => window.mockSocket.onmessage({data: JSON.stringify({type: 'fullState', currentMap: 'woods', selfRemoteId: 'me', partyPositions: {me: {remoteId: 'me', map: 'woods', position: {x: 80, z: 80}}}})}));
  await page.waitForFunction(() => {
    const c=document.getElementById('map'); const p=c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data;
    return p[0]>180 && p[1]>170 && p[2]<160;
  });
});

test('tile-only maps render from the local cache', async t => {
  const html = await readFile(new URL('../../../internal/overlay/mapassets/localmap.html', import.meta.url));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=', 'base64');
  const server = createServer((req,res) => {
    if (req.url === '/nexus/map-catalog') { res.setHeader('content-type','application/json'); res.end(JSON.stringify([{name:'the-lab',asset:'',tiles:'/nexus/map-tile/the-lab/{x}/{y}',bounds:[[0,0],[100,100]],rotation:0,transform:[1,0,1,0]}])); }
    else if (req.url.startsWith('/nexus/map-tile/')) { res.setHeader('content-type','image/png'); res.end(png); }
    else { res.setHeader('content-type','text/html'); res.end(html); }
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const browser=await chromium.launch({headless:true}); t.after(() => browser.close());
  const page=await browser.newPage();
  await page.addInitScript(() => { window.WebSocket=class {}; });
  await page.goto(`http://127.0.0.1:${server.address().port}/nexus/local-map?map=the-lab`);
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('16/16'));
});
