"""Repair the PowerShell extended-string serialization in public release metadata."""
import json
import pathlib
import shutil
import time

api=pathlib.Path('/var/www/tarkov-client/updates/repos/ObsidianNetwork/Tarkov-Nexus/releases')
index=api/'index.json'
releases=json.loads(index.read_text())
backup=pathlib.Path('/var/backups/tarkov-client-metadata')/str(time.time_ns())
backup.mkdir(parents=True)
shutil.copyfile(index,backup/'index.json')
for release in releases:
 body=release.get('body')
 if isinstance(body,dict):
  value=body.get('value')
  if not isinstance(value,str): raise ValueError('body object has no string value')
  release['body']=value
 if not isinstance(release.get('body'),str): raise ValueError('invalid body')
 tag=release['tag_name']
 if '/' in tag or '\\' in tag: raise ValueError('invalid tag')
 target=api/'tags'/tag
 if target.exists(): shutil.copyfile(target,backup/tag)
 temp=target.with_name(target.name+'.repair-tmp')
 temp.write_text(json.dumps(release,ensure_ascii=False),encoding='utf-8')
 temp.replace(target)
temp=index.with_name('index.repair-tmp')
temp.write_text(json.dumps(releases,ensure_ascii=False),encoding='utf-8')
temp.replace(index)
print('Repaired release list and exact tags:', ', '.join(r['tag_name'] for r in releases))
print('Backup:',backup)
