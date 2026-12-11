from pathlib import Path
import json,urllib.request,urllib.parse,concurrent.futures,hashlib,time,sys
r=Path(sys.argv[1]).resolve();r.mkdir(parents=True,exist_ok=True)
if not (r/'tree.json').exists():
 (r/'tree.json').write_bytes(urllib.request.urlopen('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/0943055db6ec570bcef9f2c8b41c9e5467c808f9?recursive=1').read())
j=json.loads((r/'tree.json').read_text());index={x['path']:x for x in j['tree'] if x['type']=='blob'}
models=['Male_Adult_02','Male_Adult_04','Male_Adult_08','Female_Adult_01']
clips={'idle':'static/m_idle_neutral_01','talk':'static/m_gestic_talk_neutral_01','listen':'static/m_idle_breathe_01','nervous':'static/m_idle_nervous_03','cough':'static/m_idle_cough_01','walk':'xy/m_walk_neutral_01','back':'xy/m_walk_slow_01','infected':'xy/m_walk_bruised','stumble':'xy/m_walk_drunk','femaleWalk':'xy/f_walk_neutral_01','femaleIdle':'static/f_idle_neutral_01'}
paths=['LICENSE.md']
for name in models:
 prefix='Assets/Avatars/Adults/'+name+'/'
 paths.extend(p for p in index if p.startswith(prefix) and (p.endswith('_facial.fbx') or p.endswith('.tga')))
for key,short in clips.items():
 group,filename=short.split('/');paths.append('Assets/Animations/all_animations_max_motextr_'+group+'/'+filename+'.max.fbx')
def get(p):
 target=r/'source'/p;target.parent.mkdir(parents=True,exist_ok=True)
 if target.exists() and target.stat().st_size==index[p]['size']:data=target.read_bytes()
 else:
  url='https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/'+j['sha']+'/'+urllib.parse.quote(p)
  for attempt in range(3):
   try:data=urllib.request.urlopen(url,timeout=90).read();break
   except Exception:
    if attempt==2:raise
    time.sleep(1)
 sha=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest();assert sha==index[p]['sha'],p
 target.write_bytes(data)
 return {'path':p,'url':'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/'+j['sha']+'/'+urllib.parse.quote(p),'git_sha':sha,'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data)}
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
 records=[]
 for record in pool.map(get,paths):records.append(record);print(record['path'],record['bytes'],flush=True)
(r/'sources.json').write_text(json.dumps({'revision':j['sha'],'models':models,'clips':clips,'files':records},indent=2)+'\n')
