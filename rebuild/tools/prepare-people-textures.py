from pathlib import Path
from PIL import Image,ImageEnhance,ImageFilter
import numpy as np,json,sys
r=Path(sys.argv[1]).resolve();dest=r/'prepared';dest.mkdir(exist_ok=True)
specs={'resident':'Male_Adult_02','worker':'Male_Adult_04','contact':'Male_Adult_08','female':'Female_Adult_01'}
records={}
for role,name in specs.items():
 src=r/'source/Assets/Avatars/Adults'/name/'Textures';out=dest/role;out.mkdir(exist_ok=True)
 prefix=next(src.glob('*_head_color.tga')).name.split('_head_')[0]
 for part in ['head','body','opacity']:
  color=src/(prefix+'_'+part+'_color.tga')
  if not color.exists():continue
  im=Image.open(color)
  size=2048 if part=='head' else 1024
  im=im.resize((size,size),Image.Resampling.LANCZOS)
  im.save(out/(part+'.png' if part=='opacity' else part+'.jpg'),**({} if part=='opacity' else {'quality':93,'subsampling':0}))
  if part=='opacity':continue
  normal=Image.open(src/(prefix+'_'+part+'_normal.tga')).convert('RGB').resize((size,size),Image.Resampling.LANCZOS)
  # Rocketbox's Max maps use DirectX's downward green tangent axis.
  a=np.array(normal);a[:,:,1]=255-a[:,:,1];Image.fromarray(a).save(out/(part+'-normal.jpg'),quality=95,subsampling=0)
  spec=np.array(Image.open(src/(prefix+'_'+part+'_specular.tga')).convert('L').resize((1024,1024),Image.Resampling.LANCZOS))/255.
  rough=np.clip((.84-spec*(.33 if part=='head' else .24))*255,75,235).astype('uint8')
  Image.fromarray(rough).save(out/(part+'-rough.jpg'),quality=92)
  if role=='contact':continue
  base=np.array(im.convert('RGB')).astype(float)/255;h,w=base.shape[:2];y,x=np.mgrid[0:h,0:w]/float(w)
  gray=base@np.array([.2126,.7152,.0722]);c=(base*.58+gray[:,:,None]*.42)*np.array([.87,.91,.86])
  noise=(np.sin(x*91+np.sin(y*42))*np.sin(y*113+np.sin(x*37))*.5+.5)
  def ellipse(cx,cy,rx,ry):return np.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2)*1.8)
  if part=='head':
   # Bruised eye sockets and dried lip/temple marks follow the original UV face.
   bruising=ellipse(.43,.303,.044,.027)+ellipse(.566,.303,.044,.027)
   c=c*(1-bruising[:,:,None]*.36)+np.array([.20,.17,.18])*bruising[:,:,None]*.27
   blood=ellipse(.51,.407,.033,.014)*.64+ellipse(.358,.338,.009,.040)*noise*.8
   c=c*(1-blood[:,:,None])+np.array([.19,.06,.047])*blood[:,:,None]
   # Eyeballs retain their colour and contrast, rather than becoming pale lamps.
   eyes=(x<.36)&(y>.82);c[eyes]=base[eyes]*.91
  else:
   stains=np.clip((noise-.32)*1.2,0,.8)*(.3+ellipse(.42,.52,.28,.24))
   c=c*(1-stains[:,:,None]*.42)+np.array([.12,.075,.045])*stains[:,:,None]*.13
  Image.fromarray(np.clip(c*255,0,255).astype('uint8')).save(out/(part+'-infected.jpg'),quality=93,subsampling=0)
 records[role]={'source':name,'prefix':prefix}
(dest/'models.json').write_text(json.dumps(records,indent=2))
print(records)
