"""Apply Russian map strings to the offline POI snapshot.

Usage: python tools/localize-map-snapshot.py test-runtime/maps_ru.json
Names not supplied by the Russian source are translated/transliterated below.
Source identifiers and coordinates are preserved for synchronization.
"""
import gzip
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
path = root / 'app/internal/overlay/mapassets/poi.json.gz'
data = json.loads(gzip.decompress(path.read_bytes()))
ru = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8-sig'))['data']
aliases = {
 'EXFIL_ZB013': 'ex_customs_pmc_zb1013', 'Dorms V-Ex': 'ex_customs_pmc_auto',
 'ZB-1011': 'ex_customs_pmc_zb1011', 'Crossroads': 'ex_customs_pmc_crossroads',
 'Old Gas Station': 'ex_customs_pmc_gasstation', 'Trailer Park': 'ex_customs_pmc_trailerpark',
 'Railroad To Military Base': 'ex_customs_scav_rail_milbase', 'Railroad To Port': 'ex_customs_scav_rail_port',
 'Railroad To Tarkov': 'ex_customs_scav_rail_tarkov', 'Administration Gate': 'ex_customs_scav_admin',
 'customs_sniper_exit': 'ex_customs_pmc_flare', 'Military Checkpoint': 'ex_customs_scav_milbase_cp',
 'Custom_scav_pmc': 'ex_customs_coop_boiler', 'customs_secret_voron_boat': 'ex_customs_secret_voron_boat',
 'customs_secret_voron_bunker': 'ex_customs_secret_voron_bunker',
 'SE Exfil': 'ex_interchange_pmc_emercom', 'NW Exfil': 'ex_interchange_pmc_railway',
 'PP Exfil': 'ex_interchange_pmc_auto', 'Interchange Cooperation': 'ex_interchange_coop_basement',
 'Saferoom Exfil': 'ex_interchange_pmc_saferoom',
}
extra = {
 'Shack': 'Времянка', 'Trailer Park Workers Shack': 'Времянка в трейлерном парке',
 'Warehouse 17': 'Склад 17', 'Old Azs Gate': 'Ворота старой заправки',
 'Factory Far Corner': 'Дальний угол завода', 'V-Ex_light': 'А-выход дорога к военной базе',
 'bossTagillaAgro': 'Тень Тагиллы', 'bossKillaAgro': 'Мстительный Килла',
 'bossKnight': 'Найт', 'followerBigPipe': 'Биг Пайп', 'followerBirdEye': 'Берд Ай',
 'pmcBotBlackDiv': 'Чёрный дивизион', 'bossBullyBlackDiv': 'Чёрный дивизион',
 'followerBullyBlackDiv': 'Свита Чёрного дивизиона', 'blackDivision': 'Чёрный дивизион',
 'bossWedge': 'Ведж', 'bossWedgeLab': 'Ведж (Лаборатория)', 'followerZryachiy': 'Охранник Зрячего',
}

def russian(value):
 return (value or '').replace('Pinewood', 'Пайнвуд').replace('Nakatani', 'Накатани').replace('Tartowers', 'Тартауэрс').replace('(Dark)', '(тёмная)')

def lookup(key, fallback=''):
 key = (key or '').strip()
 return russian(extra.get(key) or ru.get(aliases.get(key,key)) or fallback)

for key, obj in data.get('mobs',{}).items():
 obj['nameRu'] = lookup(obj.get('name',key), 'Боец')
for key, obj in data.get('lootContainers',{}).items():
 obj['nameRu'] = lookup(obj.get('name',key), 'Контейнер')

for map_id, m in data['maps'].items():
 m['nameRu'] = lookup(map_id+' Name', 'Локация')
 for point in m.get('extracts',[]):
  point['nameRu'] = lookup(point['name'], point.get('nameRu',''))
  if not point['nameRu'] or re.search('[a-zA-Z]',point['nameRu']):
   raise ValueError(f"Missing Russian exit: {m['normalizedName']}: {point['name']}")
 for point in m.get('transits',[]):
  target=data['maps'].get(point.get('map'),{})
  point['nameRu']='Переход: '+lookup(target.get('id',point.get('map',''))+' Name','другая локация')
  point['descriptionRu']=point['nameRu']
 for point in m.get('bosses',[]):
  point['nameRu']=lookup(point.get('mob'),'Босс')
 for point in m.get('lootContainers',[]):
  point['nameRu']=data['lootContainers'].get(point.get('lootContainer'),{}).get('nameRu','Контейнер')
 for point in m.get('spawns',[]):
  point['nameRu']='Точка появления'
 for point in m.get('hazards',[]):
  point['nameRu']={'ScavRole/Marksman':'Зона снайпера','DamageType_Landmine':'Мины'}.get(point.get('name'),'Опасная зона')
 for index,point in enumerate(m.get('switches',[]),1):
  name=point.get('name','').lower()
  label='Выключатель'
  for fragment,text in [('alarm','Отключение сигнализации'),('call_button','Вызов лифта'),('floor_button','Кнопка лифта'),('water','Управление водой'),('pump','Насос'),('valve','Вентиль'),('power','Питание'),('electric','Питание'),('gatesbutton','Открытие ворот'),('trap','Отключение ловушек'),('gaz_cutter','Газорез')]:
   if fragment in name: label=text;break
  point['nameRu']=f'{label} № {index}'
 for category in ['extracts','transits','bosses','lootContainers','spawns','hazards','switches']:
  for point in m.get(category,[]):
   if re.search('[a-zA-Z]',point['nameRu']):raise ValueError('Non-Russian map label: '+point['nameRu'])

data['translations'].update(ru)
data['localization']={'language':'ru','source':'tarkov.dev Russian map strings; legacy aliases and transliterations maintained in tools/localize-map-snapshot.py'}
path.write_bytes(gzip.compress(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
print('Localized',len(data['maps']),'maps and',sum(len(m.get('extracts',[])) for m in data['maps'].values()),'exit markers')
