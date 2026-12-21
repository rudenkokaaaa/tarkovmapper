(() => {
  const panel = document.querySelector('#ov-raid');
  const share = document.querySelector('#plan-share');
  const mode = document.querySelector('#plan-mode');
  const location = document.querySelector('#plan-location');
  const status = document.querySelector('#plan-status');
  const results = document.querySelector('#plan-results');
  let scope = '', consent = '', busy = false, withdrawing = false;
  let locations, packed = new Set(), lastSent = '', lastAttempt = 0;
  let currentView = '';
  const endpoint = 'http://127.0.0.1:44444/nexus/';
  const mapNames = {'customs':'Таможня','woods':'Лес','shoreline':'Берег','factory':'Завод','interchange':'Развязка','reserve':'Резерв','lighthouse':'Маяк','streets-of-tarkov':'Улицы Таркова','ground-zero':'Эпицентр','ground-zero-21':'Эпицентр 21+','the-lab':'Лаборатория'};

  function ownProgress() {
    return {
      active: taskCatalog.filter(t => activeTasks[t.id] && !taskDone(t.id)).map(t => t.id),
      completed: taskCatalog.filter(t => taskDone(t.id)).map(t => t.id),
      objectives: Object.keys(objectiveState).filter(k => objectiveState[k]).map(k => k.split(':')[1]).filter(Boolean),
      mode: mode.value, priority: selectedTaskId || ''
    };
  }

  function recommendations(players) {
    const maps = new Map(), unknown = new Set();
    const tasks = new Map(taskCatalog.map(t => [t.id,t]));
    for (const [id,player] of Object.entries(players)) {
      if (mode.value !== 'unknown' && player.mode !== 'unknown' && player.mode !== mode.value) continue;
      const done = new Set(player.completed), objectives = new Set(player.objectives);
      for (const taskId of player.active || []) {
        const task = tasks.get(taskId);
        if (!task || done.has(taskId)) continue;
        for (const objective of task.objectives || []) {
          if (objectives.has(objective.id)) continue;
          const targets = new Set((objective.points || []).map(p => p.map).filter(Boolean));
          if (!targets.size && task.map) targets.add(task.map);
          if (!targets.size) unknown.add(task.name);
          for (const map of targets) {
            if (!maps.has(map)) maps.set(map,{id:map, people:new Set(), owners:new Map(), rows:[], priority:0, chains:0});
            const entry = maps.get(map);
            entry.people.add(id);
            if (!entry.owners.has(taskId)) entry.owners.set(taskId,new Set());
            const owners = entry.owners.get(taskId);
            if (!owners.has(id)) {
              if (player.priority === taskId) entry.priority++;
              if (taskCatalog.some(next => next.requires?.includes(taskId) && !done.has(next.id))) entry.chains++;
            }
            owners.add(id);
            entry.rows.push({name:player.name, task, objective});
          }
        }
      }
    }
    const ranked = [...maps.values()];
    for (const map of ranked) map.shared = [...map.owners.values()].filter(o => o.size > 1).length;
    ranked.sort((a,b) => b.people.size-a.people.size || b.shared-a.shared || b.priority-a.priority || b.rows.length-a.rows.length || b.chains-a.chains || a.id.localeCompare(b.id));
    return {ranked,unknown};
  }

  function render(players) {
    const key = JSON.stringify([players,mode.value,location.value,scope,locations]);
    if (key === currentView) return;
    currentView = key;
    const {ranked,unknown} = recommendations(players);
    const previous = location.value;
    location.replaceChildren(...ranked.map(map => new Option((locations[map.id] || map.id)+' · участников '+map.people.size+' · общих заданий '+map.shared+' · целей '+map.rows.length,map.id)));
    if (ranked.some(m => m.id === previous)) location.value = previous;
    const cards=document.querySelector('#raid-cards');
    cards.replaceChildren(...ranked.map(map=>{
      const button=document.createElement('button');
      button.setAttribute('aria-pressed',String(map.id===location.value));
      const title=document.createElement('strong'); title.textContent=locations[map.id] || map.id;
      const stats=document.createElement('span'); stats.textContent='Участников: '+map.people.size+' · Целей: '+map.rows.length;
      const meter=document.createElement('meter'); meter.min=0; meter.max=Object.keys(players).length; meter.value=map.people.size; meter.setAttribute('aria-label','Участники с целями на локации');
      const shared=document.createElement('small'); shared.textContent='Общих заданий: '+map.shared;
      button.append(title,stats,meter,shared);
      button.onclick=()=>{location.value=map.id;render(players);cards.querySelector('[aria-pressed=true]')?.focus()};
      return button;
    }));
    results.replaceChildren();
    function line(text) {const p=document.createElement('p'); p.textContent=text; results.append(p);}
    const choice = ranked.find(m => m.id === location.value);
    if (!choice) line('Для выбранного режима пока нет активных заданий с известной локацией.');
    if (unknown.size) line('Локация цели не подтверждена: '+[...unknown].join(', '));
    if (!choice) return;
    const supplies = new Map();
    function addSupply(id,name,count) {
      const current=supplies.get(id);
      supplies.set(id,{name,count:(current?.count || 0)+count});
    }
    const groups=new Map();
    const keys=new Set();
    for (const {task,objective,name} of choice.rows) {
      const owner=name+' · '+task.name;
      if (!groups.has(owner)) {
        const card=document.createElement('details'); card.className='raid-goals'; card.open=groups.size===0;
        const heading=document.createElement('summary'); heading.textContent=owner;
        const list=document.createElement('ul'); groups.set(owner,list); card.append(heading,list); results.append(card);
      }
      const goal=document.createElement('li'); goal.textContent=objective.description;groups.get(owner).append(goal);
      for (const group of task.keys || []) {
        if (group.map === choice.id) for (const item of group.keys || []) {
          if (!keys.has(item.id)) addSupply(item.id,item.name,1);
          keys.add(item.id);
        }
      }
      if (['plantItem','plantQuestItem','mark','useItem'].includes(objective.type)) {
        const items=objective.items || [];
        for (const item of items) addSupply(item.id,item.name,objective.count || 1);
        if (!items.length) {
          const marker=objective.type==='mark' && /MS2000|МС2000/i.test(objective.description);
          addSupply(marker?'MS2000':objective.id,marker?'Маячок MS2000':objective.description,objective.count || 1);
        }
      }
    }
    const kit=document.createElement('section'); kit.className='raid-kit';
    const heading=document.createElement('h3'); kit.append(heading); results.append(kit);
    function countPacked(){heading.textContent='Снаряжение · '+[...supplies.keys()].filter(id=>packed.has(choice.id+':'+id)).length+' / '+supplies.size}
    countPacked();
    if (!supplies.size) heading.textContent='В каталоге нет списка снаряжения для этих целей';
    for (const [id,{name,count}] of supplies) {
      const key = choice.id+':'+id, label = document.createElement('label'), check = document.createElement('input');
      check.type='checkbox'; check.checked=packed.has(key);
      check.onchange=()=>{if(check.checked)packed.add(key);else packed.delete(key);countPacked()};
      label.append(check,document.createTextNode(' Беру с собой: '+name+' × '+count)); kit.append(label);
    }
    line('Экипировку и особые условия сверьте с описаниями целей. Комплектность инвентаря не проверена.');
  }

  async function refresh() {
    if (busy || (panel.hidden && !consent && !withdrawing)) return;
    busy = true;
    try {
      if (!locations) {
        const catalog = await (await fetch(endpoint+'poi-data')).json();
        locations = Object.fromEntries(Object.values(catalog.maps).map(m => [m.id,mapNames[m.normalizedName] || m.normalizedName]));
      }
      const state = await (await fetch(endpoint+'state',{cache:'no-store'})).json();
      const party = await window.go.main.MapWindowApp.Control('status','');
      completedTasks = state.completedQuests || {};
      const routes = state.routes || {};
      const joined = party.connected && party.inParty && party.partyCode === routes.partyCode;
      const nextScope = joined ? JSON.stringify([party.clientId,party.partyCode,routes.epoch]) : '';
      if (scope !== nextScope) {
        scope=nextScope; consent=''; withdrawing=false; share.checked=false; packed.clear(); lastSent='';
      }
      share.disabled = !joined || !taskCatalog.length;
      const own = ownProgress();
      const players = {...(joined ? routes.plans : {})};
      const published = players[party.clientId];
      const sharing = consent && consent === scope;
      const payload = JSON.stringify(sharing ? own : null);
      const synced = sharing ? published && Object.entries(own).every(([k,v])=>JSON.stringify(published[k])===JSON.stringify(v)) : !published;
      if (joined && !synced && (sharing || withdrawing) && (payload !== lastSent || Date.now()-lastAttempt>5000)) {
        await window.go.main.MapWindowApp.Control('plan',JSON.stringify({partyCode:party.partyCode,epoch:routes.epoch,plan:sharing?own:null}));
        lastSent=payload;lastAttempt=Date.now();
      }
      if (synced && withdrawing) withdrawing=false;
      if (joined && published && !sharing && !withdrawing) {
        // A reopened window must reflect the server's existing consent and offer withdrawal.
        share.checked=true; consent=scope;
      }
      status.textContent = !joined?'Вступите в группу для общего плана.':withdrawing?'Отзываем доступ…':sharing?(synced?'Группа видит ваш прогресс.':'Синхронизация…'):'Ваш прогресс виден только вам.';
      players[party.clientId || 'local']={...own,name:'Вы'};
      render(players);
    } catch (error) {status.textContent='Не удалось обновить план: '+String(error);}
    finally {busy=false;}
  }
  share.disabled=true;
  share.onchange=()=>{consent=share.checked?scope:''; withdrawing=!share.checked; lastSent=''; refresh()};
  window.addEventListener('raid-open',refresh); location.onchange=refresh; mode.onchange=refresh;
  setInterval(refresh,2000);
})();

