import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Static dressing stays outside walking volume. All route-blocking architecture
// lives in arena-layouts; this pass adds surface detail without invisible cover.
export function dressArena(scene,layout,{dark,hazard,metal,concrete},live){
  const W=layout.width,D=layout.depth,batches=new Map(),matrix=new THREE.Matrix4(),quaternion=new THREE.Quaternion(),vector=new THREE.Vector3();
  const stripe=new THREE.MeshStandardMaterial({color:'#707451',roughness:.94});
  const band=concrete.clone();band.color.set(layout.id==='service'?'#596b65':'#555d50');
  const faded=new THREE.MeshStandardMaterial({color:'#9ca18b',roughness:1});
  const rusty=new THREE.MeshStandardMaterial({color:'#51483b',roughness:.9});
  const glass=new THREE.MeshStandardMaterial({color:'#142220',roughness:.26,metalness:.45});
  const chalk=new THREE.MeshStandardMaterial({color:'#8c9584',roughness:.9});
  const indicator=new THREE.MeshStandardMaterial({color:'#a7bd90',emissive:'#709b65',emissiveIntensity:.45,roughness:.6});
  const amber=new THREE.MeshStandardMaterial({color:'#be9e5d',emissive:'#aa7934',emissiveIntensity:.9,roughness:.6});
  function box(size,pos,material=dark,rotation=[0,0,0]){
    const geometry=new THREE.BoxGeometry(...size);quaternion.setFromEuler(new THREE.Euler(...rotation));matrix.compose(vector.set(...pos),quaternion,new THREE.Vector3(1,1,1));geometry.applyMatrix4(matrix);
    if(!batches.has(material))batches.set(material,[]);batches.get(material).push(geometry);
  }
  const signCache=new Map();
  function label(title,subtitle,width=1.4,height=.4,{paper=false,red=false}={}){
    const key=title+'|'+subtitle+'|'+paper+'|'+red;
    if(signCache.has(key))return signCache.get(key);
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=256;const g=canvas.getContext('2d');
    g.fillStyle=paper?'#b3b39c':red?'#533e33':'#26332d';g.fillRect(0,0,768,256);
    g.strokeStyle=paper?'#5d6356':'#7b8772';g.lineWidth=3;g.strokeRect(7,7,754,242);
    g.fillStyle=paper?'#28342d':'#c5c8ae';g.font='bold 72px monospace';g.textBaseline='middle';g.textAlign='left';g.fillText(title,30,93,700);
    g.font='29px monospace';g.fillText(subtitle,30,177,700);
    // Deterministic chips and grime unify signs with the original worn textures.
    for(let i=0;i<135;i++){const x=(i*71.31)%768,y=(i*43.17)%256;g.fillStyle=i%3?'#15221b2b':'#e1dfbd25';g.fillRect(x,y,2+i%12,1+i%3);}
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const material=new THREE.MeshStandardMaterial({map:texture,roughness:.96});
    signCache.set(key,material);return material;
  }
  function plaque(title,sub,pos,angle,width=1.4,height=.4,options){
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),label(title,sub,width,height,options));mesh.position.set(...pos);mesh.rotation.y=angle;scene.add(mesh);return mesh;
  }
  // Shoulder-height paint band, plinth and upper conduit line are consistent
  // throughout every arena in the Readiness Centre.
  for(const side of [-1,1]){
    box([W,.82,.022],[0,.48,side*(D/2-.018)],band);
    box([W,.10,.028],[0,.10,side*(D/2-.035)],dark);
    box([W,.035,.03],[0,.91,side*(D/2-.038)],faded);
    box([W,.14,.14],[0,2.98,side*(D/2-.08)],dark);
    box([.022,.82,D],[side*(W/2-.018),.48,0],band);
    box([.028,.10,D],[side*(W/2-.035),.10,0],dark);
    box([.03,.035,D],[side*(W/2-.038),.91,0],faded);
    box([.14,.14,D],[side*(W/2-.08),2.98,0],dark);
  }
  // Armoured observation windows sit against the perimeter, beyond navigation.
  for(const side of [-1,1])for(const x of [-W*.27,W*.27]){
    const z=side*(D/2-.04),angle=side>0?Math.PI:0;
    box([2.35,.88,.045],[x,2.03,z],glass);
    for(const offset of [-1.22,1.22])box([.09,1.02,.10],[x+offset,2.03,z-side*.025],dark);
    for(const y of [1.55,2.51])box([2.5,.09,.10],[x,y,z-side*.025],dark);
    for(const offset of [-.6,0,.6])box([.035,.86,.065],[x+offset,2.03,z-side*.043],chalk);
    // Horizontal slats catch the ceiling light, with a dark office behind them.
    for(let y=1.7;y<2.5;y+=.16)box([2.3,.028,.025],[x,y,z-side*.05],band);
    plaque('OBSERVATION',live?'LIVE RELEASE / STAND CLEAR':'ASSESSMENT IN PROGRESS',[x,2.72,z-side*.03],angle,2.35,.32);
  }
  // Electrical boxes, vent slots and small emergency placards give long walls
  // a sense of purpose while remaining flush to the solid boundary.
  for(const side of [-1,1])for(const z of [-D*.25,D*.25]){
    const x=side*(W/2-.09),angle=-side*Math.PI/2;
    box([.12,.70,.48],[x,1.43,z],band);
    box([.015,.62,.40],[x-side*.07,1.43,z],dark);
    for(let y=1.25;y<1.6;y+=.065)box([.022,.017,.28],[x-side*.083,y,z],chalk);
    box([.024,.055,.05],[x-side*.09,1.69,z-.13],indicator);
    box([.065,1.18,.055],[x,2.34,z],rusty);
    plaque('POWER','ISOLATE BEFORE ENTRY',[x-side*.09,1.05,z],angle,.53,.20,{paper:true});
    plaque(live?'BIOHAZARD':'EYE PROTECTION',live?'CONTAINMENT WING':'KEEP YOUR MASK ON',[side*(W/2-.04),2.35,z+1.18],angle,1.4,.43,{paper:true,red:live});
  }
  // Overhead ladders and bundled cable. Instanced-looking detail is baked into
  // a few shared meshes rather than hundreds of extra scene draw calls.
  for(const x of [-2.2,2.2]){
    for(const offset of [-.19,.19])box([.045,.10,D],[x+offset,3.14,0],rusty);
    for(let z=-D/2+.2;z<D/2;z+=.48)box([.44,.028,.035],[x,3.10,z],dark);
    for(const offset of [-.10,-.035,.04,.10])box([.025,.028,D],[x+offset,3.15,0],dark);
    for(let z=-D/2+2;z<D/2;z+=4.8)box([.035,.45,.035],[x,3.40,z],rusty);
  }
  for(let z=-D/2+1;z<D/2;z+=6.4){
    for(const side of [-1,1])box([2.2,.07,.07],[side*(W/2-1),3.28,z],dark,[0,0,side*.22]);
  }
  // Low-key guide strips and striped release areas are a floor overlay, so
  // physical collision and bot navigation remain identical to the map plan.
  const floorCanvas=document.createElement('canvas');floorCanvas.width=floorCanvas.height=1024;const g=floorCanvas.getContext('2d');
  const sx=x=>(x/W+.5)*1024,sz=z=>(z/D+.5)*1024;
  g.strokeStyle='#b1a66065';g.lineWidth=3;g.setLineDash([10,6]);g.strokeRect(36,36,952,952);g.setLineDash([]);
  for(const [i,spawn]of layout.spawns.entries()){
    const x=sx(spawn[0]),y=sz(spawn[1]);g.save();g.translate(x,y);g.rotate(-Math.atan2(spawn[0],spawn[1]));
    g.strokeStyle='#b9ab6880';g.lineWidth=3;g.strokeRect(-29,-28,58,56);g.font='bold 20px monospace';g.textAlign='center';g.fillStyle='#d0c58e80';g.fillText(String(i+1).padStart(2,'0'),0,8);
    for(let n=-24;n<25;n+=12){g.beginPath();g.moveTo(n,34);g.lineTo(n+6,41);g.stroke();}g.restore();
  }
  // Transverse scraped-away sections break up the applied paint.
  g.globalCompositeOperation='destination-out';
  for(let i=0;i<1500;i++){g.fillStyle=`rgba(0,0,0,${.08+(i%5)*.07})`;g.fillRect((i*73.131)%1024,(i*159.711)%1024,3+i%17,1+i%3);}
  const floorMap=new THREE.CanvasTexture(floorCanvas);floorMap.colorSpace=THREE.SRGBColorSpace;
  const floorMark=new THREE.Mesh(new THREE.PlaneGeometry(W,D),new THREE.MeshStandardMaterial({map:floorMap,transparent:true,depthWrite:false,roughness:1,polygonOffset:true,polygonOffsetFactor:-2}));floorMark.rotation.x=-Math.PI/2;floorMark.position.y=.006;scene.add(floorMark);
  for(const x of [-W/2+1.9,W/2-1.9]){
    // These are flush drain grates, not raised obstacles.
    for(let z=-D/2+2;z<D/2-1;z+=2.8){box([.16,.007,1.1],[x,.008,z],dark);for(let n=0;n<6;n++)box([.18,.01,.025],[x,.016,z-.45+n*.18],rusty);}
  }
  // Match physical cover with construction details: reinforced panels,
  // equipment service faces, crate corners and repeated facility asset labels.
  layout.cover.forEach((b,i)=>{
    const wall=['wall','plaster','servicewall'].includes(b.type),alongX=b.w>b.d;
    if(wall){
      const bandSize=alongX?[b.w,.75,.018]:[.018,.75,b.d];
      for(const side of [-1,1])box(bandSize,[b.x+(alongX?0:side*(b.w/2+.012)),.45,b.z+(alongX?side*(b.d/2+.012):0)],band);
      box([b.w+.035,.065,b.d+.035],[b.x,b.h+.005,b.z],dark);
      for(const side of [-1,1]){
        const x=b.x+(alongX?side*(b.w/2-.06):0),z=b.z+(alongX?0:side*(b.d/2-.06));
        box([alongX?.045:b.w+.025,b.h,alongX?b.d+.025:.045],[x,b.h/2,z],rusty);
      }
      if(b.type==='servicewall'){
        const angle=alongX?0:Math.PI/2;
        plaque(i%2?'PLANT ROOM':'SERVICE ACCESS','WING C / AUTHORIZED PERSONNEL',[b.x+(alongX?0:b.w/2+.03),2.24,b.z+(alongX?b.d/2+.03:0)],angle,Math.min(1.8,Math.max(b.w,b.d)-.2),.36);
      }
    }
    if(b.type==='tower'){
      // A sealed observation core, retaining the exact solid map footprint.
      for(const side of [-1,1]){
        box([b.w*.72,.44,.025],[b.x,2.48,b.z+side*(b.d/2+.045)],glass);
        box([.025,.44,b.d*.72],[b.x+side*(b.w/2+.045),2.48,b.z],glass);
        for(const y of [2.24,2.72]){
          box([b.w*.79,.045,.045],[b.x,y,b.z+side*(b.d/2+.065)],chalk);
          box([.045,.045,b.d*.79],[b.x+side*(b.w/2+.065),y,b.z],chalk);
        }
        plaque('CONTROL','OBSERVATION / FIELD 01',[b.x,1.65,b.z+side*(b.d/2+.025)],side<0?Math.PI:0,1.75,.45);
      }
    }
    if(b.type==='crate'){
      for(const x of [-1,1])for(const z of [-1,1])box([.12,b.h+.015,.12],[b.x+x*(b.w/2-.05),b.h/2,b.z+z*(b.d/2-.05)],rusty);
      plaque('Q / '+String(420+i),'FIELD EQUIPMENT',[b.x,b.h*.57,b.z+b.d/2+.025],0,Math.min(b.w*.68,1.3),.32,{paper:true});
    }
    if(b.type==='container'){
      const faceZ=b.w>b.d;
      const angle=faceZ?0:Math.PI/2;
      plaque('QRF / '+String(4410+i),'READINESS CENTRE · SEALED STORES',[b.x+(faceZ?0:b.w/2+.065),1.7,b.z+(faceZ?b.d/2+.065:0)],angle,1.8,.50);
      if(b.d>b.w)for(let z=-b.d/2+.1;z<b.d/2;z+=.26)for(const side of [-1,1])box([.045,b.h-.14,.04],[b.x+side*(b.w/2+.023),b.h/2,b.z+z],rusty);
      for(const side of [-1,1]){
        const z=b.z+side*b.d/2;
        box([b.w+.04,.10,.06],[b.x,.12,z],dark);
        if(b.w<b.d){box([.06,b.h,.06],[b.x-b.w*.3,b.h/2,z+side*.04],rusty);box([.06,b.h,.06],[b.x+b.w*.3,b.h/2,z+side*.04],rusty);}
      }
    }
    if(b.type==='cabinet'||b.type==='machine'){
      box([b.w+.02,.10,b.d+.02],[b.x,.11,b.z],dark);box([b.w+.02,.10,b.d+.02],[b.x,b.h-.04,b.z],dark);
      for(const side of [-1,1]){
        const x=b.x+side*(b.w/2+.025);
        box([.035,b.h*.68,b.d*.84],[x,b.h*.53,b.z],band);
        for(let y=.34;y<b.h*.55;y+=.12)box([.045,.04,b.d*.65],[x+side*.02,y,b.z],dark);
        for(let z=-b.d*.30;z<b.d*.40;z+=.6){box([.05,.055,.11],[x+side*.025,b.h*.78,b.z+z],i%2?indicator:amber);}
      }
      plaque(b.type==='cabinet'?'AIR HANDLING':'PUMP ASSEMBLY','QRF / MAINTENANCE ONLY',[b.x,b.h*.62,b.z+b.d/2+.028],0,Math.min(1.35,b.w*.8),.36,{paper:true});
    }
  });
  for(const [material,parts]of batches){const geometry=mergeGeometries(parts,false);parts.forEach(p=>p.dispose());if(geometry){const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;mesh.castShadow=false;scene.add(mesh);}}
  return {plaque};
}
