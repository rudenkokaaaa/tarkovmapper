"""Merge downloaded tarkov.dev task data and Russian translations into the offline snapshot.

Usage: python tools/refresh-quest-snapshot.py tasks.json tasks_ru.json traders_ru.json
Inputs are public JSON responses from json.tarkov.dev/regular/.
"""
import copy
import gzip
import json
import math
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
snapshot = root / 'app/internal/overlay/mapassets/tasks.json.gz'
source, ru, traders = (json.loads(Path(path).read_text(encoding='utf-8'))['data'] for path in sys.argv[1:4])
old = json.loads(gzip.decompress(snapshot.read_bytes()))
existing = {task['id']: task for task in old['tasks']}
tasks = source['tasks']
if len(tasks) < 100:
    raise ValueError('Refusing to replace catalogue with unexpectedly small source')
result = []
for task_id, raw in tasks.items():
    task = copy.deepcopy(existing.get(task_id, {}))
    task.update(id=task_id, name=ru.get(raw.get('name'), task.get('name', raw.get('normalizedName', task_id))),
                normalizedName=raw.get('normalizedName', task.get('normalizedName', '')),
                trader=traders.get(str(raw.get('trader')) + ' Nickname', task.get('trader', '')),
                minPlayerLevel=raw.get('minPlayerLevel') or 0,
                wikiLink=raw.get('wikiLink') or task.get('wikiLink', ''),
                kappaRequired=bool(raw.get('kappaRequired')),
                lightkeeperRequired=bool(raw.get('lightkeeperRequired')),
                requires=[r['task'] for r in raw.get('taskRequirements', []) if r.get('task') and 'complete' in r.get('status', [])])
    previous = {o.get('id'): o for o in task.get('objectives', [])}
    objectives = []
    for obj in raw.get('objectives', []):
        objective = copy.deepcopy(previous.get(obj.get('id'), {}))
        description = ru.get(obj.get('description'), objective.get('description', ''))
        objective.update(id=obj.get('id'), type=obj.get('type', ''), description=description,
                         untranslated=not bool(description), optional=bool(obj.get('optional')))
        points = []
        for zone in obj.get('zones') or []:
            pos = zone.get('position') or {}
            if zone.get('map') and all(isinstance(pos.get(k), (int, float)) and math.isfinite(pos[k]) for k in ('x', 'z')):
                points.append({'map': zone['map'], 'x': pos['x'], 'y': pos.get('y', 0), 'z': pos['z']})
        if points:
            objective['points'] = points
        objectives.append(objective)
    task['objectives'] = objectives
    result.append(task)
snapshot.write_bytes(gzip.compress(json.dumps({'tasks': result}, ensure_ascii=False, separators=(',', ':')).encode('utf-8'), mtime=0))
print(f'Updated {len(result)} tasks; {sum(len(o.get("points", [])) for t in result for o in t["objectives"])} objective points')
