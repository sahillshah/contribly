import json,sys,pathlib,urllib.request
out={}
for y in ['2026','2025','2024']:
 def get(kind):
  url='https://summerofcode.withgoogle.com/api/'+('program/'+y+'/organizations/' if kind=='organizations' else 'archive/programs/'+y+'/projects/')
  return json.load(open(pathlib.Path(sys.argv[1])/(y+kind)) if len(sys.argv)>1 else urllib.request.urlopen(url,timeout=45))
 orgs={o['slug']:dict(name=o['name'],tags=o['tech_tags'],source=o['source_code'],ideas=o['ideas_link'],projects=[]) for o in get('organizations')}
 for p in get('projects'):
  orgs.setdefault(p['organization_slug'],dict(name=p['organization_name'],tags=[],projects=[]))['projects'].append([p['title'],p['mentor_names'],p['tech_tags'],p['id']])
 print(y,len(orgs),sum(len(o['projects']) for o in orgs.values()))
 out[y]=orgs
pathlib.Path('client/src/gsoc.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')
