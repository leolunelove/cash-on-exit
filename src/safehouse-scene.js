import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {KIT} from './asset-materials.js';
import {SET} from './settings.js';
import {preloadOriginalPistolProp,createOriginalPistolDisplay} from './pistol-prop.js';
import {preloadWeaponLibrary,createWeaponVisual,fieldWeaponDescriptor} from './weapon-library.js';

// A private room, rather than another arena. Everything is local and owned by
// this scene except the shared weapon finishes from the equipment factories.
export async function createSafehouseScene(canvas,{onStation=()=>{},onNearby=()=>{},onReady=()=>{},onContextExit=()=>{},onCapture=()=>{},onUnavailable=()=>{}}={}){
  if(!canvas?.getContext)throw new Error('A canvas is required for the safehouse.');
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  try{await Promise.all([preloadOriginalPistolProp(),preloadWeaponLibrary()]);}catch(error){renderer.dispose();throw error;}
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,1.25));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.35;
  const scene=new THREE.Scene();scene.background=new THREE.Color('#151c1b');scene.fog=new THREE.Fog('#18201f',5.7,13);
  const camera=new THREE.PerspectiveCamera(58,1,.035,22);camera.rotation.order='YXZ';
  const room=new THREE.Group(),equipment=new THREE.Group();scene.add(room,equipment);
  const materials=new Set(),textures=new Set(),listeners=[],keys=new Set();
  let disposed=false,lost=false,exploring=false,dragging=false,wasLocked=false,frame=0,lastTime=0,lastDraw=0,time=0,nearby=null,nearbyID=null,contextStation=null,ignoreUnlock=false;
  let yaw=0,pitch=0,moveVelocity=new THREE.Vector2(),step=0,lastPointer={x:0,y:0},displayGun=null,displayAsset=null,displayKey=null;
  const player=new THREE.Vector3(.12,1.59,1.85),direction=new THREE.Vector3(),toStation=new THREE.Vector3();
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches??false;
  const listen=(target,type,fn,options)=>{target.addEventListener(type,fn,options);listeners.push(()=>target.removeEventListener(type,fn,options));};
  const ownMaterial=options=>{const m=new THREE.MeshStandardMaterial(options);materials.add(m);return m;};
  const ownTexture=c=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;textures.add(t);return t;};
  function rng(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
  function surface(kind){
    const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),random=rng(kind==='floor'?217:76);
    const data=g.createImageData(256,256);for(let i=0;i<data.data.length;i+=4){const v=kind==='floor'?145+random()*33:172+random()*32;data.data[i]=v;data.data[i+1]=v;data.data[i+2]=v-3;data.data[i+3]=255;}g.putImageData(data,0,0);
    for(let i=0;i<65;i++){const x=random()*256,y=random()*256,r=5+random()*55;const gradient=g.createRadialGradient(x,y,0,x,y,r);gradient.addColorStop(0,`rgba(26,32,28,${random()*.16})`);gradient.addColorStop(1,'rgba(26,32,28,0)');g.fillStyle=gradient;g.fillRect(x-r,y-r,r*2,r*2);}
    g.lineWidth=.5;g.strokeStyle='rgba(23,28,26,.23)';for(let i=0;i<24;i++){const x=random()*256,y=random()*256;g.beginPath();g.moveTo(x,y);g.lineTo(x+random()*30,y+random()*8);g.stroke();}
    const map=ownTexture(c);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(kind==='floor'?3:2,kind==='floor'?4:2);map.anisotropy=2;return map;
  }
  const concreteMap=surface('wall'),floorMap=surface('floor');
  const concrete=ownMaterial({color:'#858a7d',map:concreteMap,bumpMap:concreteMap,bumpScale:.012,roughness:1});
  const lowerWall=ownMaterial({color:'#4b5b50',map:concreteMap,bumpMap:concreteMap,bumpScale:.009,roughness:.97});
  const floorMat=ownMaterial({color:'#71766b',map:floorMap,bumpMap:floorMap,bumpScale:.009,roughness:.94});
  const metal=ownMaterial({color:'#46504c',map:KIT.dark.map,roughness:.68,metalness:.46});
  const dark=ownMaterial({color:'#242d2a',map:KIT.rubber.map,roughness:.86,metalness:.13});
  const steel=ownMaterial({color:'#7a8278',map:KIT.steel.map,roughness:.52,metalness:.75});
  const rust=ownMaterial({color:'#75594a',map:concreteMap,roughness:.92,metalness:.16});
  const wood=ownMaterial({color:'#827259',map:KIT.fabric.map,roughness:.88});
  const cloth=ownMaterial({color:'#6e7464',map:KIT.fabric.map,bumpMap:KIT.fabric.map,bumpScale:.0015,roughness:1});
  const linen=ownMaterial({color:'#b0ac92',map:KIT.fabric.map,bumpMap:KIT.fabric.map,bumpScale:.001,roughness:1});
  const rubber=ownMaterial({color:'#29322d',map:KIT.rubber.map,roughness:.95});
  const paper=ownMaterial({color:'#c5bda5',roughness:1});
  const warmGlow=ownMaterial({color:'#f4d5a6',emissive:'#edb86b',emissiveIntensity:1.1,roughness:.7});
  const coolGlow=ownMaterial({color:'#c9e0d8',emissive:'#a8c9bc',emissiveIntensity:1.3,roughness:.7});
  function mesh(geo,mat,pos=[0,0,0],parent=room){const o=new THREE.Mesh(geo,mat);o.position.set(...pos);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
  function box(size,pos,mat=metal,bevel=0,parent=room){return mesh(bevel?new RoundedBoxGeometry(...size,1,Math.min(bevel,Math.min(...size)*.3)):new THREE.BoxGeometry(...size),mat,pos,parent);}
  function tube(radius,length,pos,mat=metal,axis='y',parent=room){const o=mesh(new THREE.CylinderGeometry(radius,radius,length,10),mat,pos,parent);if(axis==='x')o.rotation.z=Math.PI/2;if(axis==='z')o.rotation.x=Math.PI/2;return o;}
  function plane(size,pos,mat,rotation=[0,0,0],parent=room){const o=mesh(new THREE.PlaneGeometry(...size),mat,pos,parent);o.rotation.set(...rotation);o.castShadow=false;return o;}
  function textPanel(text,width,height,{bg='#27362f',fg='#c9c8ac',sub='',font=64,border=true}={}){
    const c=document.createElement('canvas');c.width=768;c.height=Math.max(128,Math.round(768*height/width));const g=c.getContext('2d');
    function draw(main=text,small=sub){g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);if(border){g.strokeStyle=fg;g.globalAlpha=.3;g.lineWidth=3;g.strokeRect(12,12,c.width-24,c.height-24);g.globalAlpha=1;}g.textAlign='left';g.textBaseline='middle';g.fillStyle=fg;g.font=`600 ${font}px monospace`;g.fillText(main,34,c.height*(small?.40:.52),c.width-68);if(small){g.globalAlpha=.72;g.font=`${Math.max(20,font*.37)}px monospace`;g.fillText(small,36,c.height*.75,c.width-72);g.globalAlpha=1;}g.fillStyle='rgba(19,29,23,.16)';for(let i=0;i<20;i++)g.fillRect(i*41%768,i*53%c.height,4+i%21,1);}
    draw();const map=ownTexture(c),mat=ownMaterial({map,roughness:1});return {mat,draw:(main,small)=>{draw(main,small);map.needsUpdate=true;}};
  }
  function sign(text,size,pos,rotation=[0,0,0],options={}){const label=textPanel(text,...size,options);plane(size,pos,label.mat,rotation);return label;}
  // Low unfinished walls, interrupted paint, pour joints and shallow beams.
  box([5.5,.17,6.9],[0,-.085,0],floorMat);
  box([.18,2.38,6.8],[-2.69,1.19,0],concrete);box([.18,2.38,6.8],[2.69,1.19,0],concrete);
  box([5.3,2.38,.18],[0,1.19,-3.39],concrete);box([5.3,2.38,.18],[0,1.19,3.39],concrete);
  box([5.5,.16,6.9],[0,2.46,0],concrete);
  box([.014,1.04,6.6],[-2.591,.52,0],lowerWall);box([.014,1.04,6.6],[2.591,.52,0],lowerWall);
  box([5.2,1.04,.014],[0,.52,-3.291],lowerWall);box([5.2,1.04,.014],[0,.52,3.291],lowerWall);
  for(const z of [-2.7,-.6,1.7])box([5.24,.18,.15],[0,2.29,z],dark);
  for(const x of [-2.57,2.57]){box([.034,.11,6.6],[x,.055,0],dark);box([.025,.018,6.6],[x,1.055,0],rust);}
  for(const z of [-2.2,0,2.2])box([5.18,.002,.009],[0,.004,z],dark);
  for(const x of [-1.3,1.3])box([.009,.002,6.58],[x,.004,0],dark);
  // Surface conduits and a tired but working extraction fan.
  tube(.038,6.56,[-2.38,2.16,0],rust,'z');tube(.023,6.56,[2.38,2.18,0],metal,'z');
  for(const z of [-2.5,-.7,1.5,2.7]){box([.12,.025,.045],[-2.38,2.20,z],steel);box([.10,.024,.04],[2.38,2.22,z],steel);}
  tube(.028,1.28,[2.5,1.52,-2.77],metal);box([.22,.28,.085],[2.5,.91,-2.77],metal,.012);
  box([.62,.51,.12],[1.98,1.83,-3.20],dark,.012);const fan=new THREE.Group();fan.position.set(1.98,1.83,-3.115);scene.add(fan);
  for(let i=0;i<5;i++){const blade=box([.065,.19,.015],[0,.07,0],metal,.01,fan);blade.rotation.z=i*Math.PI*2/5;blade.position.set(Math.sin(i*Math.PI*2/5)*.07,Math.cos(i*Math.PI*2/5)*.07,0);}
  for(let i=0;i<6;i++)box([.53,.008,.016],[1.98,1.64+i*.075,-3.088],steel);
  // Left: a repaired steel workbench. The selected owned weapon lives here.
  box([.84,.11,2.26],[-2.11,.89,-.28],wood,.009);box([.88,.025,2.30],[-2.11,.95,-.28],metal,.003);
  for(const x of [-2.43,-1.81])for(const z of [-1.25,.68])box([.055,.85,.055],[x,.425,z],metal);
  box([.74,.045,1.94],[-2.11,.27,-.28],dark);box([.70,.012,1.32],[-2.08,.971,-.25],rubber,.002);
  box([.47,.25,.58],[-2.10,.42,.22],cloth,.035);box([.48,.018,.59],[-2.10,.535,.22],dark,.003);
  box([.64,.06,.27],[-2.10,1.00,-1.13],dark,.005);for(let i=0;i<6;i++)tube(.006,.20,[-2.24+i*.055,1.035,-1.11],steel,'z');
  box([.43,.06,.20],[-2.1,.995,.67],metal,.006);for(let i=0;i<3;i++)box([.035,.018,.14],[-2.23+i*.09,1.033,.66],steel,.002);
  box([.03,.68,1.35],[-2.55,1.55,-.29],dark,.003);
  for(let z=-.8;z<=.35;z+=.115)for(let y=1.31;y<=1.82;y+=.11)tube(.006,.006,[-2.527,y,z],steel,'x');
  sign('WORKBENCH',[.72,.18],[-2.520,1.93,-.27],[0,Math.PI/2,0],{font:73,sub:'CLEAN / CHECK / PACK'});
  const gunLabel=sign('SERVICE PISTOL',[.36,.10],[-1.668,.86,-.27],[0,Math.PI/2,0],{font:50,sub:'PERSONAL EQUIPMENT'});
  // A worn desk light and its cable route have physical supports.
  tube(.075,.025,[-2.1,.988,-1.17],dark);tube(.012,.39,[-2.1,1.19,-1.17],steel);tube(.012,.24,[-1.99,1.38,-1.17],steel,'x');
  box([.23,.07,.16],[-1.87,1.36,-1.17],dark,.018);box([.19,.006,.12],[-1.87,1.32,-1.17],warmGlow,.002);
  // Right: useful supplies, mismatched tins, folded rags and a locked drawer.
  box([.76,1.83,1.18],[2.17,.915,-1.22],metal,.016);box([.022,1.69,1.04],[1.775,.94,-1.22],dark,.004);
  for(const y of [.34,.75,1.16,1.57])box([.70,.025,1.08],[2.13,y,-1.22],steel,.002);
  for(let i=0;i<3;i++){box([.27,.16,.24],[1.94,.44,-1.62+i*.30],cloth,.015);box([.285,.018,.25],[1.94,.525,-1.62+i*.30],dark,.003);}
  for(let i=0;i<4;i++){const bottle=tube(.055,.20,[1.96,.865,-1.59+i*.23],i%2?linen:rust);tube(.026,.033,[1.96,.98,-1.59+i*.23],dark);}
  for(let i=0;i<3;i++)box([.31,.045,.52],[1.99,1.20+i*.05,-1.23],linen,.012);
  box([.49,.20,.57],[2.03,1.70,-1.22],cloth,.023);box([.025,.20,.59],[2.03,1.70,-1.22],rubber);
  box([.027,.23,.032],[1.755,.28,-1.24],steel,.004);
  sign('SUPPLIES',[.76,.16],[1.757,1.91,-1.22],[0,-Math.PI/2,0],{font:80,sub:'KEEP WHAT YOU CAN CARRY'});
  // Back: the business end of the room. Paperwork, a kettle and quiet warm light.
  box([2.23,.09,.75],[.12,.76,-2.86],wood,.012);for(const x of [-.88,1.11])for(const z of [-3.13,-2.58])box([.052,.72,.052],[x,.36,z],metal);
  box([.42,.58,.60],[-.63,.36,-2.86],metal,.014);for(let i=0;i<3;i++){box([.38,.16,.015],[-.63,.18+i*.18,-2.548],dark,.003);box([.12,.016,.025],[-.63,.21+i*.18,-2.528],steel,.004);}
  box([1.72,.95,.055],[.12,1.55,-3.25],wood,.007);box([1.62,.85,.017],[.12,1.55,-3.214],cloth);
  const paperMarks=[[-.44,1.73,'COLLECTION'],[.12,1.75,'4417'],[.63,1.69,'RECEIPTS'],[-.35,1.37,'ADDRESS'],[.29,1.34,'OUTSTANDING']];
  paperMarks.forEach(([x,y,title],i)=>{const label=textPanel(title,.36,.23,{bg:i===2?'#a2aa99':'#cbc2a8',fg:'#3a443c',font:60,sub:i===1?'PRIVATE / KEEP':'FILED — AWAITING ACTION',border:false});const sheet=plane([.36,.23],[x,y,-3.197],label.mat);sheet.rotation.z=(i%3-1)*.065;box([.08,.025,.005],[x,y+.116,-3.187],linen,.001);});
  sign('CONTRACTS',[1.12,.18],[.12,2.13,-3.28],[0,0,0],{bg:'#454c3e',font:80,sub:'CLIENT / CURRENT JOB',border:false});
  const ledger=box([.29,.038,.38],[.03,.83,-2.82],dark,.004);ledger.rotation.y=-.14;
  for(let i=0;i<4;i++){const sheet=box([.27,.001,.34],[.49+i*.002,.813+i*.002,-2.79],paper);sheet.rotation.y=.07;}
  box([.19,.035,.13],[.83,.825,-2.92],metal,.007);for(let i=0;i<3;i++)box([.016,.006,.021],[.78+i*.04,.846,-2.94],dark,.001);
  tube(.048,.10,[-.31,.86,-2.68],linen);const mugHandle=mesh(new THREE.TorusGeometry(.034,.007,6,12),linen,[-.254,.866,-2.68]);mugHandle.rotation.y=Math.PI/2;
  tube(.095,.025,[-.67,.819,-2.93],dark);tube(.012,.39,[-.67,1.02,-2.93],steel);box([.25,.12,.19],[-.64,1.23,-2.91],dark,.018);box([.20,.008,.14],[-.64,1.165,-2.91],warmGlow);
  box([.45,.07,.45],[.62,.46,-2.02],cloth,.03);for(const x of [.45,.79])for(const z of [-2.18,-1.86])tube(.018,.44,[x,.22,z],metal);box([.43,.41,.045],[.62,.71,-1.805],cloth,.022);
  // A narrow cot and personal objects keep this an occupied home.
  box([.94,.08,2.03],[1.99,.34,1.75],metal,.012);for(const x of [1.59,2.38])for(const z of [.82,2.67])tube(.026,.35,[x,.175,z],metal);
  box([.88,.14,1.96],[1.99,.45,1.75],linen,.045);box([.87,.055,1.18],[1.99,.54,1.48],cloth,.025);
  for(let i=0;i<10;i++)box([.86,.006,.007],[1.99,.57,1.00+i*.105],dark,.001);
  box([.68,.13,.37],[1.99,.59,2.47],linen,.065);box([.90,.27,.045],[1.99,.57,2.79],metal,.012);
  box([.40,.50,.43],[2.11,.25,.50],wood,.015);tube(.05,.13,[2.02,.57,.52],metal);box([.18,.026,.24],[2.22,.525,.47],paper,.003);
  for(const x of [1.63,1.85]){box([.12,.14,.26],[x,.07,2.91],rubber,.022);box([.10,.12,.14],[x,.16,2.96],rubber,.018);}
  sign('NO CALLS AFTER 02:00',[.64,.14],[2.58,1.56,1.76],[0,-Math.PI/2,0],{bg:'#77796a',fg:'#28372e',font:52,border:false});
  // Front: door, coat hooks, duffel and the last check before leaving.
  box([1.12,2.07,.08],[-.35,1.035,3.25],dark,.008);box([.95,1.94,.024],[-.35,1.02,3.196],metal,.008);
  box([.04,.16,.04],[.02,1.02,3.157],steel,.005);box([.70,.018,.025],[-.35,.59,3.169],steel);
  const doorLabel=sign('STREET DOOR',[.77,.19],[-.35,1.64,3.176],[0,Math.PI,0],{font:62,sub:'READ THE CONTRACT FIRST',bg:'#777867',fg:'#262e27'});
  box([.92,.47,.71],[-1.98,.235,2.31],dark,.023);box([.96,.045,.74],[-1.98,.49,2.31],metal,.012);
  box([.61,.25,.36],[-1.98,.64,2.31],cloth,.08);for(const x of [-2.17,-1.79])box([.025,.26,.37],[x,.64,2.31],rubber,.004);
  box([.64,.09,.05],[-1.99,1.74,3.20],wood,.004);for(const x of [-2.22,-1.99,-1.76])tube(.014,.10,[x,1.72,3.12],steel,'z');
  box([.41,.56,.15],[-1.99,1.35,3.08],cloth,.046);box([.025,.50,.155],[-1.99,1.36,3.08],rubber);
  const switchPlate=box([.10,.16,.035],[.43,1.19,3.22],steel,.008);box([.035,.065,.018],[.43,1.19,3.196],linen,.002);
  // Practical lighting: low tube, warm pools at the workbench and paperwork.
  box([1.48,.055,.18],[.23,2.30,-.33],dark,.009);box([1.32,.035,.08],[.23,2.261,-.33],coolGlow,.012);
  box([.81,.045,.11],[1.69,2.27,2.05],dark,.004);box([.70,.018,.055],[1.69,2.237,2.05],coolGlow,.007);
  scene.add(new THREE.HemisphereLight('#a2b4b0','#33372b',.90));
  const cool=new THREE.PointLight('#bdd8d1',10,6.8,2);cool.position.set(.23,2.14,-.33);scene.add(cool);
  const bedLight=new THREE.PointLight('#a5bdb5',1.8,3.6,2);bedLight.position.set(1.55,2.12,1.99);scene.add(bedLight);
  const deskLight=new THREE.PointLight('#efc58a',3.6,3.4,2);deskLight.position.set(-.64,1.13,-2.88);scene.add(deskLight);
  const workLight=new THREE.SpotLight('#e9c694',14,4.5,.95,.75,2);workLight.position.set(-1.88,1.30,-1.17);workLight.target.position.set(-2.06,.75,-.28);workLight.castShadow=true;workLight.shadow.mapSize.set(512,512);workLight.shadow.bias=-.0004;workLight.shadow.normalBias=.025;scene.add(workLight,workLight.target);
  const bounce=new THREE.PointLight('#b7bd9e',1.6,5,2);bounce.position.set(-1.14,1.14,1.65);scene.add(bounce);
  // A single merged mesh per static finish keeps the detailed room inexpensive.
  function batch(){const buckets=new Map();for(const part of [...room.children])if(part.isMesh){const list=buckets.get(part.material)||[];list.push(part);buckets.set(part.material,list);}for(const [material,parts]of buckets){if(parts.length<2)continue;const gs=parts.map(p=>{p.updateMatrix();const g=p.geometry.index?p.geometry.toNonIndexed():p.geometry.clone();return g.applyMatrix4(p.matrix);});const merged=mergeGeometries(gs);gs.forEach(g=>g.dispose());if(!merged)continue;parts.forEach(p=>{p.removeFromParent();p.geometry.dispose();});mesh(merged,material);}}
  batch();
  const stations=[
    {id:'loadout',label:'Workbench',at:new THREE.Vector3(-2.02,1.19,-.28)},
    {id:'shop',label:'Supply locker',at:new THREE.Vector3(1.77,1.34,-1.22)},
    {id:'contracts',label:'Contract board',at:new THREE.Vector3(.12,1.52,-3.17)},
    {id:'door',label:'Read the contract at the desk',at:new THREE.Vector3(-.35,1.37,3.17)},
  ];
  const obstacles=[[-2.58,-1.66,-1.43,.89],[1.73,2.59,-1.86,-.58],[1.48,2.52,.69,2.82],[-1.03,1.28,-3.25,-2.47],[.35,.90,-2.26,-1.70],[-2.49,-1.47,1.91,2.72],[1.83,2.40,.27,.73]];
  const radius=.22,eye=1.59;
  function open(x,z){return x>-2.58+radius&&x<2.58-radius&&z>-3.28+radius&&z<3.28-radius&&!obstacles.some(([a,b,c,d])=>x>a-radius&&x<b+radius&&z>c-radius&&z<d+radius);}
  function move(dx,dz){const length=Math.hypot(dx,dz),steps=Math.max(1,Math.ceil(length/.07));for(let i=0;i<steps;i++){if(open(player.x+dx/steps,player.z))player.x+=dx/steps;if(open(player.x,player.z+dz/steps))player.z+=dz/steps;}}
  function showNearby(next){nearby=next;const id=next?.id??null;if(id!==nearbyID){nearbyID=id;onNearby(next?{id:next.id,label:next.label,distance:next.distance}:null);}}
  function findNearby(){
    camera.getWorldDirection(direction);let closest=null;
    for(const station of stations){toStation.copy(station.at).sub(camera.position);const distance=toStation.length();if(distance>1.88||direction.dot(toStation.multiplyScalar(1/Math.max(distance,.001)))<.70)continue;if(!closest||distance<closest.distance)closest={...station,distance};}
    showNearby(closest);
    if(contextStation){const station=stations.find(s=>s.id===contextStation);if(!station||player.distanceTo(station.at)>2.18){contextStation=null;onContextExit('distance');}}
  }
  function unlock(){dragging=false;if(document.pointerLockElement===canvas){ignoreUnlock=true;document.exitPointerLock?.();}canvas.style.cursor='default';}
  function leave(){if(disposed)return;exploring=false;dragging=false;keys.clear();moveVelocity.set(0,0);showNearby(null);unlock();}
  function requestLock(){if(!exploring||lost||document.pointerLockElement===canvas)return;try{const result=canvas.requestPointerLock?.();result?.catch?.(()=>onCapture(false));}catch{onCapture(false);}}
  function enter({capture=false}={}){if(disposed||lost)return false;exploring=true;keys.clear();moveVelocity.set(0,0);camera.position.copy(player);camera.rotation.set(pitch,yaw,0,'YXZ');canvas.style.cursor='crosshair';canvas.focus({preventScroll:true});if(capture)requestLock();findNearby();return true;}
  function setContext(id=null){contextStation=id;if(id)unlock();}
  function setAssignment({accepted=false,site=''}={}){const door=stations.find(s=>s.id==='door');door.label=accepted?'Leave for '+site:'Read the contract at the desk';doorLabel.draw(accepted?'LEAVE / '+site.toUpperCase():'STREET DOOR',accepted?'CONTRACT ACCEPTED':'READ THE CONTRACT FIRST');nearbyID=null;if(exploring)findNearby();}
  function station(){if(!exploring)return;if(contextStation){setContext(null);onContextExit('toggle');return;}if(!nearby)return;const id=nearby.id;if(id!=='door')setContext(id);onStation(id);}
  function keyDown(event){
    if(!exploring||event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyE','Escape','PageUp','PageDown','Home'].includes(event.code))event.preventDefault();
    if(event.code==='Home')pitch=0;
    if(event.code==='Escape'&&!event.repeat){if(contextStation){setContext(null);onContextExit('escape');}else{leave();onStation('pause');}return;}
    if(event.code==='KeyE'&&!event.repeat){station();return;}keys.add(event.code);
  }
  function pointerMove(event){if(!exploring)return;let dx=0,dy=0;if(document.pointerLockElement===canvas){dx=event.movementX;dy=event.movementY;}else if(dragging){dx=event.clientX-lastPointer.x;dy=event.clientY-lastPointer.y;}else return;lastPointer={x:event.clientX,y:event.clientY};const sensitivity=.0021*SET.look;yaw-=Math.max(-120,Math.min(120,dx))*sensitivity;pitch=Math.max(-1.22,Math.min(1.22,pitch-dy*sensitivity*(SET.invert?-1:1)));}
  canvas.tabIndex=canvas.tabIndex<0?0:canvas.tabIndex;canvas.setAttribute('aria-label','Private safehouse. Walk with W A S D, look with the mouse or right drag, and use nearby stations with E. Escape pauses. Panels close when you walk away.');
  listen(window,'keydown',keyDown);listen(window,'keyup',e=>keys.delete(e.code));listen(window,'blur',()=>{keys.clear();moveVelocity.set(0,0);dragging=false;});
  listen(canvas,'contextmenu',e=>{if(exploring)e.preventDefault();});
  listen(canvas,'pointerdown',e=>{if(!exploring)return;if(e.button===2){e.preventDefault();dragging=true;lastPointer={x:e.clientX,y:e.clientY};}else if(e.button===0)requestLock();});
  listen(window,'pointerup',()=>{dragging=false;});listen(window,'pointermove',pointerMove);
  listen(document,'pointerlockchange',()=>{const locked=document.pointerLockElement===canvas;const expected=ignoreUnlock;ignoreUnlock=false;onCapture(locked);if(wasLocked&&!locked&&exploring&&!expected){if(contextStation){setContext(null);onContextExit('escape');}else{leave();onStation('pause');}}wasLocked=locked;});
  listen(document,'visibilitychange',()=>{keys.clear();moveVelocity.set(0,0);lastTime=0;});
  listen(canvas,'webglcontextlost',event=>{event.preventDefault();lost=true;leave();cancelAnimationFrame(frame);onUnavailable();});
  listen(canvas,'webglcontextrestored',()=>{if(disposed)return;lost=false;lastTime=0;frame=requestAnimationFrame(render);onReady({renderer,scene});});
  function resize(){const rect=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(rect.width||window.innerWidth)),height=Math.max(1,Math.round(rect.height||window.innerHeight));renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();}
  const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;observer?.observe(canvas);listen(window,'resize',resize);resize();
  function setLoadout(resolved){
    if(disposed)return;
    const selected=resolved?.weapon??{id:'pistol',name:'Service Pistol'},id=selected.id??'pistol';
    if(displayKey!==id){
      displayAsset?.dispose();displayGun?.removeFromParent();
      if(id==='pistol'){displayAsset=createOriginalPistolDisplay();displayGun=displayAsset.root;}
      else{displayGun=createWeaponVisual(fieldWeaponDescriptor(id));displayAsset=displayGun.userData.weaponRig;}
      displayKey=id;displayGun.userData.benchWeaponId=id;
      displayGun.position.set(-2.08,1.045,id==='pistol'?.06:-.25);displayGun.rotation.set(0,.06,Math.PI/2);equipment.add(displayGun);
      // Rest the real rolled geometry on the mat. Long guns are centred along
      // the workbench; their dimensions remain at the authored metre scale.
      displayGun.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(displayGun);
      displayGun.position.y+=.980-bounds.min.y;
      if(id!=='pistol'){const center=bounds.getCenter(new THREE.Vector3());displayGun.position.x+=-2.08-center.x;displayGun.position.z+=-.25-center.z;}
    }
    gunLabel.draw((selected.name??'Service Pistol').toUpperCase(),'PERSONAL EQUIPMENT');
  }
  function render(now){
    if(disposed||lost)return;frame=requestAnimationFrame(render);if(document.hidden)return;const minStep=exploring?15:32;if(now-lastDraw<minStep)return;const dt=lastTime?Math.min(.05,(now-lastTime)/1000):0;lastTime=now;lastDraw=now;time+=dt;
    if(exploring){
      if(keys.has('ArrowLeft'))yaw+=dt*1.6;if(keys.has('ArrowRight'))yaw-=dt*1.6;
      pitch=Math.max(-1.22,Math.min(1.22,pitch+dt*1.3*(Number(keys.has('PageUp'))-Number(keys.has('PageDown')))));
      const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
      const normal=Math.max(1,Math.hypot(forward,side)),speed=1.45;const targetX=(Math.cos(yaw)*side-Math.sin(yaw)*forward)*speed/normal,targetZ=(-Math.sin(yaw)*side-Math.cos(yaw)*forward)*speed/normal;
      moveVelocity.lerp(new THREE.Vector2(targetX,targetZ),1-Math.exp(-dt*12));move(moveVelocity.x*dt,moveVelocity.y*dt);step+=moveVelocity.length()*dt*7;
      camera.position.copy(player);camera.position.y=eye+(reduced?0:Math.sin(step)*.008*Math.min(1,moveVelocity.length()));camera.rotation.set(pitch,yaw,0,'YXZ');findNearby();
    }
    if(!reduced){fan.rotation.z-=dt*.65;cool.intensity=10+Math.sin(time*1.7)*.025+Math.sin(time*43)*.006;}
    renderer.render(scene,camera);
  }
  function dispose(){
    if(disposed)return;leave();disposed=true;cancelAnimationFrame(frame);observer?.disconnect();listeners.forEach(stop=>stop());displayAsset?.dispose();scene.traverse(o=>{if(o.isMesh&&!o.userData.pistolPropResource&&!o.userData.weaponSharedGeometry)o.geometry.dispose();});materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer.dispose();
  }
  camera.position.copy(player);camera.rotation.set(pitch,yaw,0,'YXZ');setLoadout({weapon:{id:'pistol',name:'Service Pistol'}});renderer.render(scene,camera);frame=requestAnimationFrame(render);onReady({renderer,scene});
  return {enter,leave,dispose,setLoadout,setContext,setAssignment,unlock};
}
