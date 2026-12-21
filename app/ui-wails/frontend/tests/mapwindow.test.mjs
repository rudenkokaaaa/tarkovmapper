import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

let browser;
let server;
let frameServer;
let origin;
let frameOrigin;

async function listen(server) {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

before(async () => {
  const html = await readFile(new URL('../../mapwindow_assets/index.html', import.meta.url), 'utf8');
  const planner = await readFile(new URL('../../mapwindow_assets/planner.js', import.meta.url), 'utf8');
  server = createServer((req, res) => {
    if (req.url === '/planner.js') {
      res.setHeader('Content-Type','text/javascript');
      res.end(planner);
      return;
    }
    res.setHeader('Content-Type', 'text/html');
    res.end(html);
  });
  frameServer = createServer((_req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end('<body style="margin:0;background:#182333;color:white"><button style="margin:100px">Map surface</button></body>');
  });
  origin = await listen(server);
  frameOrigin = await listen(frameServer);
  browser = await chromium.launch({ headless: process.env.HEADED !== '1' });
});

after(async () => {
  await browser?.close();
  await Promise.all([server, frameServer].map(s => s && new Promise(resolve => s.close(resolve))));
});

async function openWindow(t, width = 500) {
  const page = await browser.newPage({ viewport: { width, height: 500 } });
  page.setDefaultTimeout(3000);
  t.after(() => page.close());
  const heldStarted = Promise.withResolvers();
  const backend = {
    state: { shape: 'square', opacity: 100, sequence: 0 },
    failOpacity: null,
    holdNext: false,
    releaseHeld: () => {},
    heldStarted: heldStarted.promise,
    resizeCalls: [],
  };
  await page.exposeFunction('readAppearance', () => ({ ...backend.state }));
  await page.exposeFunction('resizeCircle', (bounds, scale) => { backend.resizeCalls.push({ bounds, scale }); });
  await page.exposeFunction('writeAppearance', async (next, sequence) => {
    if (backend.holdNext) {
      backend.holdNext = false;
      heldStarted.resolve();
      await new Promise(resolve => { backend.releaseHeld = resolve; });
    }
    if (next.opacity === backend.failOpacity) throw new Error('temporary storage failure');
    if (sequence >= backend.state.sequence) {
      backend.state = { shape: next.shape, opacity: next.opacity, sequence };
    }
    return { ...backend.state };
  });
  await page.addInitScript(() => {
    window.go = { main: { MapWindowApp: {
      GetPinned: async () => false,
      GetAppearance: () => window.readAppearance(),
      SetAppearance: (next, sequence) => window.writeAppearance(next, sequence),
      GetResizeBounds: async () => ({ x: 100, y: 120, w: innerWidth * 1.25, h: innerHeight * 1.25 }),
      ResizeCircle: (bounds, scale) => window.resizeCircle(bounds, scale),
    } } };
  });
  await page.goto(origin);
  await page.waitForFunction(() => !document.getElementById('shape-btn').disabled);
  await page.locator('#map-frame').evaluate((frame, url) => { frame.src = url; }, frameOrigin);
  return { page, backend };
}

test('planner ranks shared active goals and keeps packing checks local', async t => {
  const {page} = await openWindow(t,1200);
  await page.route('http://127.0.0.1:44444/nexus/**',route=>{
    const data=route.request().url().endsWith('poi-data') ? {maps:[{id:'m',normalizedName:'woods'}]} : {routes:{partyCode:'group',epoch:0,plans:{friend:{name:'Друг',active:['q'],mode:'PvE'}}}};
    return route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.evaluate(()=>{
    window.sentPlans=[];
    window.go.main.MapWindowApp.Control=async(action,value)=>{
      if(action==='plan')window.sentPlans.push(JSON.parse(value));
      return {clientId:'self',connected:true,inParty:true,partyCode:'group'};
    };
    taskCatalog=[{id:'q',name:'Цель',map:'m',objectives:[{id:'o',type:'mark',description:'Поставьте маячок',items:[{id:'i',name:'Маячок'}]}]}];
    activeTasks={q:true};
    document.body.dataset.mode='large';
    setupOverlayGeometry();
  });
  await page.getByRole('button',{name:'Совместный рейд',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#plan-location').textContent.includes('общих заданий 1'));
  assert.equal(await page.evaluate(()=>sentPlans.length),0);
  assert.equal(await page.locator('#raid-cards button[aria-pressed=true] strong').textContent(),'Лес');
  await page.locator('#plan-results input').check({force:true});
  await page.locator('#plan-share').check({force:true});
  await page.waitForFunction(()=>sentPlans.length>0);
  const sent=await page.evaluate(()=>sentPlans[0]);
  assert.deepEqual(sent.plan.active,['q']);
  assert.equal(sent.partyCode,'group');
  assert.equal(JSON.stringify(sent).includes('Маячок'),false);
});

test('large overlay route button is visible and drawing works inside the map iframe', async t => {
 const {page}=await openWindow(t,1200);
 const mapHTML=await readFile(new URL('../../../internal/overlay/mapassets/localmap.html',import.meta.url),'utf8');
 await page.route(frameOrigin+'/route-map',route=>route.fulfill({contentType:'text/html',body:mapHTML}));
 await page.route(frameOrigin+'/nexus/**',route=>{
  const body=route.request().url().endsWith('map-catalog')?[{name:'customs',bounds:[[0,0],[100,100]],rotation:0,transform:[1,0,1,0]}]:{maps:[],tasks:[]};
  return route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
 });
 await page.route('http://127.0.0.1:44444/nexus/task-data',route=>route.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{"tasks":[]}'}));
 await page.addInitScript(()=>{window.sent=[];window.WebSocket=class{constructor(){window.mockSocket=this;this.readyState=1}send(data){sent.push(JSON.parse(data))}}});
 const navigated=page.waitForEvent('framenavigated',{predicate:f=>f.url()===frameOrigin+'/route-map'});
 await page.evaluate(url=>{
  window.go.main.MapWindowApp.Control=async()=>({connected:true,inParty:true,partyCode:'GROUP',members:[]});
  configureOverlayMode('large');document.getElementById('map-frame').src=url;
 },frameOrigin+'/route-map');
 const frame=await navigated;
 await frame.waitForFunction(()=>current);
 await frame.evaluate(()=>handle({type:'party_routes',partyCode:'GROUP',revision:0,epoch:0,strokes:[]}));
 const button=frame.locator('#route-draw');
 assert.equal(await button.isVisible(),true);
 await button.click();
 const bounds=await frame.locator('#map').boundingBox();
 await page.mouse.move(bounds.x+170,bounds.y+130);await page.mouse.down();
 await page.mouse.move(bounds.x+340,bounds.y+210,{steps:10});await page.mouse.up();
 assert.equal(await frame.evaluate(()=>sent.at(-1)?.op),'add');
});

test('quest helper retains manual goals and shows detected completions', async t => {
  const { page } = await openWindow(t);
  await page.route('http://127.0.0.1:44444/nexus/state', route => route.fulfill({
    status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json',
    body: JSON.stringify({ completedQuests: { 'quest-123': '2026-12-16T10:00:00Z' } }),
  }));
  await page.locator('#quest-btn').click();
  await page.locator('#quest-input').fill('Найти ключ');
  await page.locator('#quest-form button').click();
  await page.getByLabel('Отметить Найти ключ').check();
  await page.waitForFunction(() => document.getElementById('completed-quests').textContent.includes('quest-123'));
  await page.reload();
  await page.locator('#quest-btn').click();
  assert.equal(await page.getByLabel('Отметить Найти ключ').isChecked(), true);
});

test('quest activity and objective checkboxes persist after reload', async t => {
  const { page } = await openWindow(t);
  const task={id:'q-test',name:'Quest',trader:'Trader',minPlayerLevel:1,objectives:[{id:'o-test',description:'Objective'}]};
  await page.evaluate(task=>{document.getElementById('quest-panel').hidden=false;taskCatalog=[task];showTask(task)},task);
  await page.getByRole('button',{name:'Добавить в активные'}).click();
  await page.locator('#task-detail input[type=checkbox]').check();
  await page.reload();
  await page.evaluate(task=>{document.getElementById('quest-panel').hidden=false;taskCatalog=[task];showTask(task)},task);
  assert.equal(await page.locator('#task-detail input[type=checkbox]').isChecked(),true);
  assert.equal(await page.getByRole('button',{name:'Убрать из активных'}).count(),1);
});

test('quest detail embeds Russian guide and rejects invalid slugs', async t => {
  const { page } = await openWindow(t);
  await page.route('https://mrsouer.com/**', route => route.fulfill({status:200,contentType:'text/html',body:'<p>Wiki guide</p>'}));
  const task={id:'q',name:'Quest',trader:'Trader',minPlayerLevel:1,objectives:[],normalizedName:'friend-from-the-west-part-2'};
  await page.evaluate(task=>{document.getElementById('quest-panel').hidden=false;taskCatalog=[task];showTask(task)},task);
  assert.equal(await page.locator('#task-detail iframe').getAttribute('src'),'https://mrsouer.com/ru/eft/wiki/quests/friend-from-the-west-part-2');
  await page.frameLocator('#task-detail iframe').getByText('Wiki guide').waitFor();
  await page.evaluate(task=>{task.normalizedName='../invalid';showTask(task)},task);
  assert.equal(await page.locator('#task-detail iframe').count(),0);
});

test('minimap locks after 30 seconds, blocks controls and forwards wheel', async t => {
  const { page } = await openWindow(t);
  await page.evaluate(() => {
    window.WebSocket=class {};
    window.pendingLock=null;
    const original=window.setTimeout;
    window.setTimeout=(fn,ms,...args)=>ms===30000?(window.pendingLock=fn,123):original(fn,ms,...args);
    configureOverlayMode('mini');
  });
  assert.equal(await page.locator('#minimap-lock').isVisible(),false);
  await page.evaluate(()=>window.pendingLock());
  assert.equal(await page.locator('#minimap-lock').isVisible(),true);
  await page.evaluate(()=>{
    window.wheels=[];
    Object.defineProperty(document.getElementById('map-frame'),'contentWindow',{value:{postMessage:(msg,origin)=>window.wheels.push({msg,origin})}});
  });
  await page.locator('#minimap-lock').dispatchEvent('wheel',{deltaY:-100,clientX:200,clientY:200});
  assert.equal(await page.evaluate(()=>window.wheels[0].msg.type),'minimap-wheel');
  assert.equal(await page.evaluate(()=>window.wheels[0].msg.deltaY),-100);
});

test('minimap hides the toolbar while keeping its drag area', async t => {
  const { page } = await openWindow(t);
  await page.evaluate(() => { window.WebSocket = class {}; configureOverlayMode('mini'); });
  assert.equal(await page.locator('#titlebar').isVisible(), false);
  assert.equal(await page.locator('#titlebar-drag').isVisible(), true);
});

test('overlay menu connects and exposes minimap and quest controls', async t => {
  const { page } = await openWindow(t);
  await page.route('http://127.0.0.1:44444/nexus/task-data', route => route.fulfill({
    status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json',
    body: JSON.stringify({ tasks: [{ id: 'quest-123', name: 'Test quest', trader: 'Therapist', minPlayerLevel: 4, objectives: [{ description: 'Find the item' }] }] }),
  }));
  await page.route('http://127.0.0.1:44444/nexus/state', route => route.fulfill({
    status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json',
    body: JSON.stringify({ completedQuests: { 'quest-123': '2026-12-16T10:00:00Z' } }),
  }));
  await page.evaluate(() => {
    window.actions = [];
    window.go.main.MapWindowApp.Control = async (action, value) => {
      window.actions.push({action, value});
      return { connected: action === 'connect', latencyMs: 17, inParty: action === 'connect', partyCode: 'TEST-1234', memberCount: 2, clientId:'me', members:[{clientId:'me',displayName:'Игрок',isHost:true},{clientId:'friend',displayName:'Друг'}] };
    };
    configureOverlayMode('large');
  });
  assert.equal(await page.locator('#ov-map').isVisible(), true);
  await page.locator('#content').evaluate(el => el.classList.add('circle'));
  assert.equal(await page.locator('#content').evaluate(el => getComputedStyle(el).clipPath), 'none');
  await page.getByRole('button', {name:'Метки', exact:true}).click();
  const extracts = page.locator('#layer-grid label').filter({hasText:'Выходы'}).getByRole('checkbox');
  assert.equal(await extracts.isChecked(), true);
  await extracts.uncheck();
  assert.equal(await page.evaluate(() => window.actions.some(a => a.action === 'map-layers' && !JSON.parse(a.value).extracts)), true);
  await page.getByRole('button', {name:'Группа', exact:true}).click();
  await page.locator('#ov-nickname').fill('Тест');
  await page.getByRole('button', {name:'Подключиться', exact:true}).click();
  await page.waitForFunction(() => document.getElementById('ov-status').textContent.includes('17 мс'));
  assert.match(await page.locator('#ov-members').innerText(), /Друг/);
  await page.getByRole('button', {name:'Мини-карта', exact:true}).click();
  await page.locator('#ov-position').selectOption('top-right');
  await page.locator('#ov-hotkey').selectOption('Alt+F8');
  assert.equal(await page.evaluate(() => window.actions.some(a => a.action === 'minimap-hotkey' && a.value === 'Alt+F8')), true);
  await page.locator('#ov-shape').selectOption('circle');
  assert.equal(await page.evaluate(() => window.actions.some(a => a.action === 'minimap-shape' && a.value === 'circle')), true);
  await page.getByRole('button', {name:'Задания', exact:true}).click();
  assert.equal(await page.locator('#quest-panel').isVisible(), true);
  await page.locator('#trader-tabs').getByRole('button', {name:'Therapist'}).click();
  await page.locator('#quest-search').fill('Test quest');
  await page.waitForFunction(() => document.getElementById('completed-quests').textContent.includes('Test quest'));
  assert.equal(await page.getByRole('button', {name:'✓ Test quest · Therapist'}).count(), 0);
  await page.locator('#quest-filter').selectOption('completed');
  await page.getByRole('button', {name:'✓ Test quest · Therapist'}).click();
  assert.match(await page.locator('#task-detail').innerText(), /Find the item/);
  await page.getByRole('button', {name:'Отметить невыполненным'}).click();
  await page.locator('#quest-filter').selectOption('available');
  assert.equal(await page.getByRole('button', {name:'Test quest · Therapist'}).count(), 1);
  await page.getByRole('button', {name:'Группа', exact:true}).click();
  assert.equal(await page.locator('#ov-group').isVisible(), true);
});

test('appearance changes still save after the control pill reloads', async t => {
  const { page, backend } = await openWindow(t);
  for (const shape of ['circle', 'square', 'circle']) {
    await page.locator('#shape-btn').click();
    await page.waitForFunction(expected => confirmed.shape === expected, shape);
  }
  await page.reload();
  await page.waitForFunction(() => !document.getElementById('shape-btn').disabled);
  await page.locator('#shape-btn').click();
  await page.waitForFunction(() => confirmed.shape === 'square');
  assert.equal(backend.state.shape, 'square');
});

test('failed appearance save restores the last successful overlapping change', async t => {
  const { page, backend } = await openWindow(t);
  backend.holdNext = true;
  backend.failOpacity = 20;
  await page.locator('#shape-btn').click();
  await backend.heldStarted;
  await page.locator('#opacity-btn').click();
  await page.locator('#opacity-range').press('Home');
  backend.releaseHeld();
  await page.waitForFunction(() => current.shape === 'circle' && current.opacity === 100);
  assert.equal(backend.state.shape, 'circle');
  assert.equal(backend.state.opacity, 100);
});

test('opacity popover fits the supported 200-pixel minimum window', async t => {
  const { page } = await openWindow(t, 200);
  await page.locator('#opacity-btn').click();
  const bounds = await page.locator('#opacity-pop').boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 200,
    `opacity controls overflow the window: ${JSON.stringify(bounds)}`);
});

test('finishing a shape save preserves an active opacity drag', async t => {
  const { page, backend } = await openWindow(t);
  backend.holdNext = true;
  await page.locator('#shape-btn').click();
  await backend.heldStarted;
  await page.locator('#opacity-btn').click();
  const range = page.locator('#opacity-range');
  const bounds = await range.boundingBox();
  await page.mouse.move(bounds.x + bounds.width * 0.375, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => document.getElementById('opacity-range').value === '50');
  backend.releaseHeld();
  await page.waitForFunction(() => confirmed.shape === 'circle');
  assert.equal(await range.inputValue(), '50');
  assert.equal(await page.locator('#content').evaluate(el => el.style.getPropertyValue('--map-opacity')), '0.5');
  await page.mouse.up();
  await page.waitForFunction(() => confirmed.opacity === 50);
});

test('clicking the cross-origin map closes the opacity popover', async t => {
  const { page } = await openWindow(t);
  await page.locator('#opacity-btn').click();
  await page.frameLocator('#map-frame').getByRole('button', { name: 'Map surface' }).click();
  await page.locator('#opacity-pop').waitFor({ state: 'hidden' });
});

test('the visible circle edge resizes wide and tall windows from either side', async t => {
  const { page, backend } = await openWindow(t);
  await page.locator('#shape-btn').click();
  for (const viewport of [{ width: 640, height: 400 }, { width: 400, height: 640 }]) {
    await page.setViewportSize(viewport);
    await page.waitForFunction(width => document.getElementById('circle-resize').getAttribute('cx') === String(width / 2), viewport.width);
    const radius = Math.min(viewport.width, viewport.height) / 2 - 6;
    const start = { x: viewport.width / 2 + radius - 2, y: viewport.height / 2 };
    assert.equal(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, start), 'circle-resize');
    const count = backend.resizeCalls.length;
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x - 40, start.y, { steps: 4 });
    await page.mouse.up();
    await page.waitForFunction(() => !resizePending);
    assert.ok(backend.resizeCalls.length > count);
    const last = backend.resizeCalls.at(-1);
    assert.deepEqual(last.bounds, { x: 100, y: 120, w: viewport.width * 1.25, h: viewport.height * 1.25 });
    assert.ok(Math.abs(last.scale - 0.8) < 0.001, `unexpected scale ${last.scale}`);
  }
});

test('square resize bounds and the circle edge stay visible when the map is dimmed', async t => {
  const { page } = await openWindow(t);
  const square = page.locator('#square-outline');
  await square.waitFor({ state: 'visible' });
  assert.equal(await square.evaluate(el => getComputedStyle(el).borderTopWidth), '2px');
  await page.locator('#shape-btn').click();
  await square.waitFor({ state: 'hidden' });
  await page.locator('#opacity-btn').click();
  await page.locator('#opacity-range').press('Home');
  assert.equal(await page.locator('#resize-frame').evaluate(el => getComputedStyle(el).opacity), '1');
  assert.equal(await page.locator('#circle-outline').evaluate(el => getComputedStyle(el).strokeWidth), '2px');
});

test('a quick edge drag still commits after delayed native bounds arrive', async t => {
  const { page, backend } = await openWindow(t);
  await page.locator('#shape-btn').click();
  await page.evaluate(() => {
    const api = window.go.main.MapWindowApp;
    const read = api.GetResizeBounds;
    api.GetResizeBounds = () => new Promise(resolve => { window.releaseBounds = async () => resolve(await read()); });
  });
  await page.mouse.move(492, 250);
  await page.mouse.down();
  await page.mouse.move(442, 250);
  await page.mouse.up();
  assert.equal(backend.resizeCalls.length, 0);
  await page.evaluate(() => window.releaseBounds());
  await page.waitForFunction(() => !resizePending);
  assert.ok(Math.abs(backend.resizeCalls.at(-1).scale - 0.8) < 0.001);
});

test('Escape restores initial bounds after an in-flight circle resize', async t => {
  const { page, backend } = await openWindow(t);
  await page.locator('#shape-btn').click();
  await page.evaluate(() => {
    const api = window.go.main.MapWindowApp;
    const resize = api.ResizeCircle;
    let held = false;
    api.ResizeCircle = (bounds, scale) => {
      if (held) return resize(bounds, scale);
      held = true;
      return new Promise(resolve => { window.releaseResize = async () => resolve(await resize(bounds, scale)); });
    };
  });
  await page.mouse.move(492, 250);
  await page.mouse.down();
  await page.mouse.move(472, 250);
  await page.waitForFunction(() => typeof window.releaseResize === 'function');
  await page.mouse.move(442, 250);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.evaluate(() => window.releaseResize());
  await page.waitForFunction(() => !resizePending);
  assert.equal(backend.resizeCalls.length, 2);
  assert.equal(backend.resizeCalls.at(-1).scale, 1);
});

test('a failed native bounds read releases the handle for keyboard resizing', async t => {
  const { page, backend } = await openWindow(t);
  await page.locator('#shape-btn').click();
  await page.evaluate(() => {
    const api = window.go.main.MapWindowApp;
    const read = api.GetResizeBounds;
    api.GetResizeBounds = async () => { api.GetResizeBounds = read; throw new Error('temporary native read error'); };
  });
  await page.mouse.move(492, 250);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForFunction(() => !resizePending);
  await page.locator('#circle-resize').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => !resizePending);
  assert.equal(backend.resizeCalls.length, 1);
  assert.ok(Math.abs(backend.resizeCalls[0].scale - 1.02) < 0.001);
});

test('keyboard navigation reaches circle resizing before entering the map', async t => {
  const { page } = await openWindow(t);
  await page.locator('#shape-btn').click();
  await page.getByRole('button', { name: 'Close', exact: true }).focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'circle-resize');
});
