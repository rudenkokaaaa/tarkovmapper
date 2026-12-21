import pathlib, shutil, sys, subprocess, time, json
version=sys.argv[1]
stage=pathlib.Path('/tmp/tarkov-client-publish')
root=pathlib.Path('/var/www/tarkov-client')

def validate_release(release):
 if not isinstance(release,dict) or not isinstance(release.get('body'),str):
  raise ValueError('release.body must be a plain JSON string')
 for key in ['tag_name','name','html_url','published_at']:
  if not isinstance(release.get(key),str): raise ValueError('invalid release field: '+key)
 if not isinstance(release.get('assets'),list): raise ValueError('release.assets must be a list')

new=json.loads((stage/'release.json').read_text(encoding='utf-8-sig'))
validate_release(new)
api=root/'updates/repos/ObsidianNetwork/Tarkov-Nexus/releases'
index=api/'index.json'
old=json.loads(index.read_text()) if index.exists() else []
for release in old: validate_release(release)
def publish(src, dest):
 dest.parent.mkdir(parents=True,exist_ok=True)
 shutil.copyfile(stage/src, str(dest)+'.tmp')
 pathlib.Path(str(dest)+'.tmp').replace(dest)
for name in ['TarkovSquadMapper.exe','TarkovSquadMapper.exe.sha256','TarkovSquadMapper-Setup.exe','TarkovSquadMapper-Setup.exe.sha256']:
 publish(name,root/'downloads'/version/name)
publish('release.json',api/'tags'/('v'+version))
publish('index.html',root/'releases/tag'/('v'+version)/'index.html')
publish('index.html',root/'releases/index.html')
# Publish discovery last so clients only see complete releases.
releases=[new]+[r for r in old if r.get('tag_name')!=new['tag_name']]
(stage/'releases.json').write_text(json.dumps(releases))
publish('releases.json',index)
config=pathlib.Path('/etc/nginx/sites-available/tarkov-squad')
if not config.exists():
 matches=[p.resolve() for p in pathlib.Path('/etc/nginx/sites-enabled').iterdir() if 'server_name tarkov.koddona.ru' in p.read_text()]
 if len(matches)!=1: raise RuntimeError('Cannot identify nginx site')
 config=matches[0]
s=config.read_text()
if '# client updates' not in s:
 shutil.copyfile(config,str(config)+'.before-client-'+str(int(time.time())))
 s=s.replace('    location = /health', """    # client updates
    location = /updates/repos/ObsidianNetwork/Tarkov-Nexus/releases { alias /var/www/tarkov-client/updates/repos/ObsidianNetwork/Tarkov-Nexus/releases/index.json; default_type application/json; add_header Cache-Control 'no-cache'; }
    location /updates/ { root /var/www/tarkov-client; default_type application/json; add_header Cache-Control 'no-cache'; }
    location /downloads/ { root /var/www/tarkov-client; default_type application/octet-stream; }
    location /releases/ { root /var/www/tarkov-client; }
    location = /health""")
 config.write_text(s)
 test=subprocess.run(['nginx','-t'])
 if test.returncode: raise RuntimeError('nginx validation failed; reload skipped')
 test.check_returncode()
 subprocess.run(['systemctl','reload','nginx'],check=True)
print('Published',version)
