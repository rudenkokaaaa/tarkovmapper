import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {test} from 'node:test';
import {chromium} from 'playwright';

test('route drawing, map coordinates, remote deletion and cancelled strokes',async t=>{
 const html=await readFile(new URL('../../../internal/overlay/mapassets/localmap.html',import.meta.url));
 const server=createServer((req,res)=>{
  res.setHeader('content-type','application/json');
  if(req.url==='/nexus/map-catalog')res.end(JSON.stringify(['customs','woods'].map(name=>({name,bounds:[[0,0],[100,100]],rotation:0,transform:[1,0,1,0]}))));
  else if(req.url==='/nexus/poi-data')res.end('{"maps":[]}');
  else if(req.url==='/nexus/task-data')res.end('{"tasks":[]}');
  else {res.setHeader('content-type','text/html');res.end(html)}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const browser=await chromium.launch({headless:true});t.after(()=>browser.close());
 const pages=await Promise.all([browser.newPage(),browser.newPage()]);
 const state={type:'party_routes',partyCode:'GROUP',revision:0,strokes:[]};
 const broadcast=async()=>{for(const p of pages)await p.evaluate(state=>mockSocket.onmessage({data:JSON.stringify(state)}),state)};
 for(const p of pages){
  await p.addInitScript(()=>{window.sent=[];window.WebSocket=class{constructor(){window.mockSocket=this;this.readyState=1}send(data){window.sent.push(JSON.parse(data))}}});
  await p.goto(`http://127.0.0.1:${server.address().port}/`);
  await p.waitForFunction(()=>current);
 }
 await broadcast();
 const a=pages[0],b=pages[1];
 const oldView=await a.evaluate(()=>({...view}));
 await a.locator('#route-draw').click();
 await a.mouse.move(300,220);await a.mouse.down();await a.mouse.move(520,360,{steps:20});await a.mouse.up();
 const edit=await a.evaluate(()=>sent.at(-1));
 assert.equal(edit.op,'add');assert.equal(edit.map,'customs');assert.ok(edit.points.length>=2);
 assert.deepEqual(await a.evaluate(()=>({...view})),oldView,'drawing must not pan the map');
 assert.ok(Math.abs(edit.points[0][0]-(300-oldView.x)/oldView.scale)<.002,'stroke coordinates must be map coordinates');
 state.revision++;state.strokes=[{id:edit.id,map:edit.map,points:edit.points}];await broadcast();
 assert.equal(await b.evaluate(()=>routeState.strokes.length),1);
 await b.evaluate(()=>{view.scale*=1.5;view.x+=50;drawMarkers()});
 assert.deepEqual(await b.evaluate(()=>routeState.strokes[0].points),edit.points,'zoom must preserve route coordinates');
 await b.locator('#route-undo').click();assert.equal(await b.evaluate(()=>sent.at(-1).op),'delete');
 state.revision++;state.strokes=[];await broadcast();
 assert.equal(await a.evaluate(()=>routeState.strokes.length),0);
 await a.mouse.move(300,220);await a.mouse.down();await a.mouse.move(400,280,{steps:10});await a.keyboard.press('Escape');await a.mouse.up();
 assert.equal(await a.evaluate(()=>sent.filter(m=>m.op==='add').length),1,'cancel must not publish');
 state.revision++;state.strokes=[{id:'woods-only',map:'woods',points:[[1,2],[3,4]]}];await broadcast();
 await a.locator('#route-clear').click();assert.equal(await a.evaluate(()=>sent.at(-1).map),'customs');
 await b.reload();await b.waitForFunction(()=>current);
 await b.evaluate(state=>mockSocket.onmessage({data:JSON.stringify({type:'fullState',routes:state,currentMap:'woods'})}),state);
 assert.equal(await b.evaluate(()=>routeState.strokes[0].id),'woods-only','reopened map must restore current group routes');
 await a.locator('#route-draw').click();
 await a.mouse.move(300,220);await a.mouse.down();await a.mouse.move(400,280,{steps:10});
 state.epoch=1;state.revision++;state.strokes=[];await broadcast();
 await a.mouse.up();
 assert.equal(await a.evaluate(()=>routeDraft),null,'raid end must cancel the unfinished line');
 assert.equal(await a.evaluate(()=>sent.filter(m=>m.op==='add').length),1,'old draft must not be sent after raid reset');
 await a.mouse.move(300,220);await a.mouse.down();await a.mouse.move(400,280,{steps:10});await a.mouse.up();
 assert.equal(await a.evaluate(()=>sent.at(-1).epoch),1,'next raid must use the current route epoch');

});
