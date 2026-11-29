import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {KIT,kitLabel} from './asset-materials.js';
import {buildFieldWeapon} from './field-weapon-models.js';
import {hasWeaponLibrary,createWeaponVisual} from './weapon-library.js';

const {rubber,steel,dark}=KIT;
function mesh(geo,mat,parent,pos=[0,0,0]){const m=new THREE.Mesh(geo,mat);m.position.set(...pos);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function box(parent,size,pos,mat=dark,bevel=0){const geo=bevel?new RoundedBoxGeometry(...size,1,Math.min(bevel,Math.min(...size)*.3)):new THREE.BoxGeometry(...size);return mesh(geo,mat,parent,pos);}
function tube(parent,r,len,pos,mat=steel,axis='z',r2=r){const m=mesh(new THREE.CylinderGeometry(r,r2,len,12),mat,parent,pos);if(axis==='z')m.rotation.x=Math.PI/2;if(axis==='x')m.rotation.z=Math.PI/2;return m;}
function ball(parent,r,pos,mat,scale=[1,1,1]){const m=mesh(new THREE.SphereGeometry(r,14,10),mat,parent,pos);m.scale.set(...scale);return m;}
function capsule(parent,r,length,pos,mat=KIT.fabric){return mesh(new THREE.CapsuleGeometry(r,length,4,10),mat,parent,pos);}
function badge(parent,text,pos,size=[.12,.03],angle=0){const m=mesh(new THREE.PlaneGeometry(...size),kitLabel(text),parent,pos);m.rotation.y=angle;return m;}
function screw(parent,pos,axis='x',r=.004){return tube(parent,r,.003,pos,steel,axis);}
// Merge static parts by finish. Articulated groups and retained objects stay
// separate; the extra detail costs triangles rather than hundreds of draws.
function batch(parent){
  for(const child of [...parent.children])if(child.isGroup)batch(child);
  const buckets=new Map();
  for(const child of [...parent.children])if(child.isMesh&&child.visible&&!child.userData.keep&&!Array.isArray(child.material)&&!child.material.transparent){
    const key=child.material;const list=buckets.get(key)||[];list.push(child);buckets.set(key,list);
  }
  for(const [material,parts]of buckets){if(parts.length<2)continue;
    const geometries=parts.map(m=>{m.updateMatrix();const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(m.matrix);return g;});
    const combined=mergeGeometries(geometries);geometries.forEach(g=>g.dispose());if(!combined)continue;
    parts.forEach(m=>{parent.remove(m);m.geometry.dispose();});mesh(combined,material,parent);
  }
}
function sleeves(root,supportZ){
  // A relaxed support grip and a continuous cuff replace the disconnected
  // cylinders. The same canvas and glove are used by the visor-wipe hand.
  const right=capsule(root,.046,.19,[.085,-.225,.065],KIT.fabric);right.rotation.set(-.55,0,.43);
  const left=capsule(root,.046,.20,[-.105,-.19,-.18],KIT.fabric);left.rotation.set(.6,0,-.5);
  const rCuff=tube(root,.047,.045,[.037,-.145,.010],KIT.webbing,'y');rCuff.rotation.x=-.3;
  const lCuff=tube(root,.047,.04,[-.058,-.115,supportZ+.055],KIT.webbing,'y');lCuff.rotation.x=.4;
  ball(root,.049,[.024,-.098,-.014],rubber,[.88,1.17,1]);
  for(let i=0;i<4;i++){const f=capsule(root,.010,.028,[.037-i*.017,-.087,-.058],rubber);f.rotation.x=Math.PI/2;}
  ball(root,.047,[-.025,-.075,supportZ],rubber,[1.1,.83,1.2]);
  for(let i=0;i<3;i++){const f=capsule(root,.010,.035,[-.046+i*.019,-.074,supportZ-.028],rubber);f.rotation.z=Math.PI/2;}
  box(root,[.025,.015,.006],[.048,-.106,.027],KIT.webbing,.002);
}

export function makeMarker(weapon,colour='#566052',{hands=false}={}){
  if(hasWeaponLibrary())return createWeaponVisual({...weapon,kind:'marker'});
  const root=new THREE.Group(),paint=KIT.polymer.clone();paint.color.set(colour);
  const long=['rifle','burst','marksman','sniper','pump','shotgun'].includes(weapon.kind),length=weapon.length;
  // A compact field marker: milled upper, regulator, gas line and offset loader.
  box(root,[.075,.086,long?.28:.21],[0,.005,-.13],paint,.013);
  tube(root,.034,.27,[0,.026,-.14],dark);
  box(root,[.051,.11,.065],[0,-.094,-.045],rubber,.009).rotation.x=-.20;
  for(const x of [-.028,.028])box(root,[.005,.068,.047],[x,-.101,-.048],paint,.002);
  tube(root,.017,length,[0,.027,-.14-length/2],steel);
  tube(root,.022,.057,[0,.027,-.15-length],dark);
  for(let i=0;i<4;i++)tube(root,.0185,.006,[0,.027,-.38-i*.041],rubber);
  for(const side of [-1,1])for(let i=0;i<5;i++)screw(root,[side*.018,.027,-length*.8-.06-i*.014],'x',.0018);
  tube(root,.022,.076,[.045,.095,-.14],steel,'y');
  const hopper=ball(root,.103,[.076,.18,-.18],paint,[.80,.62,1.35]);hopper.userData.keep=true;
  box(root,[.105,.009,.18],[.076,.173,-.18],rubber,.003);
  const loaderLid=mesh(new THREE.TorusGeometry(.046,.003,6,20),rubber,root,[.076,.237,-.13]);loaderLid.rotation.x=Math.PI/2;
  tube(root,.043,.007,[.076,.24,-.13],dark,'y');
  const tank=tube(root,.047,.21,[0,-.15,.105],dark);tank.userData.keep=true;
  ball(root,.047,[0,-.15,.215],dark,[1,1,.7]);ball(root,.047,[0,-.15,-.005],steel,[1,1,.65]);
  for(const z of [.03,.17])tube(root,.048,.025,[0,-.15,z],rubber);
  badge(root,'FIELD / 18',[.049,-.15,.09],[.075,.022],Math.PI/2);
  tube(root,.019,.105,[0,-.107,-.205],paint,'y');tube(root,.022,.018,[0,-.164,-.205],rubber,'y');
  const hoseCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(.027,-.16,.015),new THREE.Vector3(.065,-.19,-.08),new THREE.Vector3(.06,-.17,-.19),new THREE.Vector3(.025,-.15,-.205)]);
  mesh(new THREE.TubeGeometry(hoseCurve,12,.006,6,false),rubber,root);
  const guard=mesh(new THREE.TorusGeometry(.027,.004,5,14,Math.PI*1.65),dark,root,[0,-.074,-.117]);guard.rotation.y=Math.PI/2;
  box(root,[.008,.035,.01],[0,-.065,-.108],steel,.002).rotation.x=.30;
  if(long){box(root,[.059,.058,.18],[0,-.015,-.31],rubber,.009);for(let i=0;i<5;i++)box(root,[.064,.006,.011],[0,-.044,-.25-i*.028],dark,.002);}
  for(const x of [-.040,.040])for(const z of [-.045,-.15,-.235])screw(root,[x,0,z]);
  badge(root,'Q / M18',[.041,.012,-.13],[.11,.025],Math.PI/2);
  box(root,[.013,.018,.014],[0,.075,-.40],dark,.003);box(root,[.031,.016,.014],[0,.075,-.025],dark,.003);
  if(hands)sleeves(root,long?-.32:-.18);
  root.userData={hopper,tank,weapon};batch(root);return root;
}

export function makeAirsoft(weapon,{hands=false}={}){
  if(hasWeaponLibrary()){
    const authored=createWeaponVisual(weapon);
    if(authored)return authored;
  }
  const root=new THREE.Group(),kind=weapon.kind,L=weapon.length,{polymer}=KIT,slide=steel;
  const sidearm=kind==='pistol'||kind==='revolver';
  if(kind==='pistol'){
    box(root,[.050,.052,.225],[0,.016,-.14],slide,.007);
    box(root,[.048,.031,.15],[0,-.026,-.10],polymer,.006);
    const grip=box(root,[.047,.108,.064],[0,-.09,-.025],polymer,.010);grip.rotation.x=-.22;
    for(const side of [-1,1]){
      const panel=box(root,[.004,.075,.046],[side*.024,-.094,-.023],rubber,.002);panel.rotation.x=-.22;
      for(let i=0;i<6;i++)box(root,[.003,.023,.003],[side*.026,.024,-.045-i*.008],dark);
    }
    tube(root,.010,.015,[0,.015,-.261],dark);tube(root,.006,.002,[0,.015,-.270],rubber);
    const guard=mesh(new THREE.TorusGeometry(.024,.004,5,12,Math.PI*1.65),dark,root,[0,-.063,-.095]);guard.rotation.y=Math.PI/2;
    box(root,[.011,.012,.011],[0,.051,-.239],dark,.002);box(root,[.031,.011,.012],[0,.051,-.041],dark,.002);
    box(root,[.009,.032,.009],[0,-.052,-.089],steel,.002).rotation.x=.2;
    box(root,[.007,.008,.035],[-.028,-.018,-.061],steel,.002);
    badge(root,'Q / P12',[.027,.015,-.17],[.085,.018],Math.PI/2);
  }else if(kind==='revolver'){
    tube(root,.038,.076,[0,-.004,-.11],slide);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;tube(root,.008,.078,[Math.cos(a)*.032,-.004+Math.sin(a)*.032,-.11],dark);}
    box(root,[.038,.046,.17],[0,.022,-.20],slide,.006);tube(root,.011,.18,[0,.017,-.235],dark);
    const grip=box(root,[.051,.105,.066],[0,-.085,-.018],polymer,.012);grip.rotation.x=-.25;
    box(root,[.014,.014,.014],[0,.052,-.32],dark,.002);
    const guard=mesh(new THREE.TorusGeometry(.026,.004,5,14,Math.PI*1.7),steel,root,[0,-.057,-.075]);guard.rotation.y=Math.PI/2;
    screw(root,[.027,-.067,-.015]);box(root,[.016,.022,.016],[0,.042,-.015],dark,.003).rotation.x=-.3;
  }else{
    buildFieldWeapon(root,weapon,{hands});
    badge(root,'4417 / ISSUED',[.034,-.007,-.19],[.061,.011],Math.PI/2);
  }
  // Worn inventory tape is the shared issue-kit signature across modes.
  box(root,[.003,.013,.027],[sidearm?.029:.038,-.009,-.07],KIT.tape,.001);
  if(hands)sleeves(root,sidearm?-.16:-.32);
  root.userData={...root.userData,weapon,airsoft:true};batch(root);return root;
}

export function makeTrainee(actor,weapon,splatMap,{paint=true}={}){
  const root=new THREE.Group(),body=new THREE.Group();root.add(body);
  const {fabric,vest,webbing}=KIT;
  // Proportions follow a suited field operator: narrow helmet, curved shoulders,
  // compressed plate carrier and layered kneepads rather than toy armour blocks.
  const torso=capsule(body,.197,.32,[0,1.13,0],fabric);torso.scale.set(1.07,1,.71);
  capsule(body,.15,.045,[0,.90,0],fabric).rotation.z=Math.PI/2;
  box(body,[.345,.34,.09],[0,1.19,-.123],vest,.022);
  box(body,[.322,.31,.085],[0,1.19,.115],vest,.021);
  for(const side of [-1,1]){
    box(body,[.055,.28,.035],[side*.137,1.36,-.095],webbing,.009).rotation.x=-.15;
    box(body,[.042,.037,.014],[side*.137,1.27,-.12],rubber,.004);
    box(body,[.045,.023,.008],[side*.137,1.31,-.13],steel,.002);
  }
  for(let row=0;row<3;row++)for(let col=0;col<5;col++)box(body,[.049,.012,.009],[-.12+col*.060,1.20-row*.049,-.174],webbing,.002);
  for(const x of [-.10,0,.10]){
    box(body,[.079,.13,.060],[x,1.055,-.172],vest,.010);
    box(body,[.081,.032,.064],[x,1.12,-.174],webbing,.006);
    box(body,[.014,.088,.005],[x,1.06,-.205],rubber,.002);
  }
  tube(body,.178,.055,[0,.89,0],webbing,'y').scale.z=.78;
  box(body,[.050,.036,.018],[0,.89,-.149],steel,.004);
  for(const side of [-1,1])box(body,[.092,.14,.065],[side*.22,.91,.035],vest,.012);
  box(body,[.076,.16,.051],[.19,1.28,.04],dark,.009);
  tube(body,.003,.13,[.20,1.42,.04],rubber,'y');
  badge(body,`Q / ${String(actor.id+1).padStart(2,'0')}`,[0,1.32,-.176],[.14,.035],Math.PI);
  // Face coverage remains serious, fully masked and consistent for paint/airsoft.
  capsule(body,.071,.049,[0,1.46,0],rubber);
  ball(body,.166,[0,1.64,.012],vest,[1,1.08,.96]);
  const visor=ball(body,.146,[0,1.65,-.076],KIT.glass,[.97,.53,.76]);
  box(body,[.258,.025,.061],[0,1.71,-.11],rubber,.010);
  box(body,[.222,.102,.082],[0,1.535,-.126],rubber,.020);
  for(const x of [-.075,-.045,-.015,.015,.045,.075])box(body,[.013,.046,.006],[x,1.535,-.170],dark,.002);
  for(const side of [-1,1]){
    box(body,[.027,.073,.072],[side*.151,1.645,.015],rubber,.011);
    tube(body,.023,.026,[side*.167,1.633,.018],steel,'x');
    box(body,[.009,.043,.075],[side*.144,1.692,.02],webbing,.003);
  }
  box(body,[.058,.029,.036],[0,1.793,-.013],webbing,.006);
  const legs=[],arms=[];
  for(const side of [-1,1]){
    const hip=new THREE.Group();hip.position.set(side*.115,.87,0);body.add(hip);legs.push(hip);
    capsule(hip,.092,.21,[0,-.17,0],fabric).scale.z=.94;
    box(hip,[.070,.12,.030],[side*.073,-.17,.015],vest,.012);
    box(hip,[.075,.028,.035],[side*.073,-.105,.014],webbing,.006);
    const shin=new THREE.Group();shin.position.y=-.35;hip.add(shin);
    capsule(shin,.073,.30,[0,-.21,.002],fabric);
    box(shin,[.117,.139,.041],[0,-.025,-.068],rubber,.025);
    box(shin,[.092,.096,.020],[0,-.021,-.093],dark,.020);
    for(const y of [-.045,.018])tube(shin,.076,.019,[0,y,.003],webbing,'y');
    box(shin,[.135,.104,.213],[0,-.445,-.045],rubber,.025);
    box(shin,[.141,.025,.22],[0,-.489,-.046],dark,.006);
    for(let i=0;i<4;i++)box(shin,[.078,.007,.007],[0,-.395,-.078-i*.015],webbing,.002);
    hip.userData.shin=shin;
    const shoulder=new THREE.Group();shoulder.position.set(side*.227,1.35,0);body.add(shoulder);arms.push(shoulder);
    const upper=capsule(shoulder,.075,.15,[side*.008,-.12,-.025],fabric);upper.rotation.x=.34;
    const fore=capsule(shoulder,.064,.17,[-side*.055,-.23,-.16],fabric);fore.rotation.x=1.02;fore.rotation.z=-side*.3;
    const elbow=box(shoulder,[.094,.084,.032],[side*.005,-.21,-.013],rubber,.018);elbow.rotation.x=.3;
    const band=tube(shoulder,.077,.046,[side*.006,-.095,-.027],webbing,'y');band.rotation.x=.34;
    box(shoulder,[.009,.046,.052],[side*.080,-.095,-.027],KIT.tape,.003);
    ball(shoulder,.052,[-side*.085,-.26,-.29],rubber,[.88,.92,1.20]);
    for(let i=0;i<3;i++)box(shoulder,[.017,.015,.039],[-side*.085+(i-1)*.017,-.243,-.321],dark,.004);
  }
  const marker=paint?makeMarker(weapon,'#566052'):makeAirsoft(weapon);marker.position.set(.06,1.16,-.31);marker.scale.setScalar(.85);body.add(marker);
  const hitPaint=new THREE.Mesh(new THREE.PlaneGeometry(.29,.29),new THREE.MeshBasicMaterial({map:splatMap,color:actor.colour,transparent:true,depthWrite:false,side:THREE.DoubleSide}));hitPaint.position.set(0,1.2,-.21);hitPaint.visible=false;body.add(hitPaint);
  const ring=new THREE.Mesh(new THREE.RingGeometry(.40,.43,32),new THREE.MeshBasicMaterial({color:actor.colour,transparent:true,opacity:.45,side:THREE.DoubleSide,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.025;root.add(ring);
  const shield=new THREE.Mesh(new THREE.CapsuleGeometry(.38,1.05,4,10),new THREE.MeshBasicMaterial({color:actor.colour,wireframe:true,transparent:true,opacity:.12,depthWrite:false}));shield.position.y=.95;shield.visible=false;body.add(shield);
  batch(body);return {root,body,legs,arms,marker,hitPaint,ring,shield,stage:0};
}
