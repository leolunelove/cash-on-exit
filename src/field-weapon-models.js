import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {WEAPON_FINISH as F} from './weapon-materials.js';

function part(root,geometry,material,at=[0,0,0]){const m=new THREE.Mesh(geometry,material);m.position.set(...at);m.castShadow=m.receiveShadow=true;root.add(m);return m;}
function block(root,size,at,material=F.receiver,r=.003){return part(root,new RoundedBoxGeometry(...size,1,Math.min(r,Math.min(...size)*.35)),material,at);}
function cylinder(root,r,len,at,material=F.steel,axis='z',segments=20,r2=r){const m=part(root,new THREE.CylinderGeometry(r,r2,len,segments),material,at);m.rotation[axis==='z'?'x':'z']=axis==='y'?0:Math.PI/2;return m;}
function ring(root,r,t,at,material=F.steel,axis='z'){const m=part(root,new THREE.TorusGeometry(r,t,6,20),material,at);if(axis==='x')m.rotation.y=Math.PI/2;if(axis==='y')m.rotation.x=Math.PI/2;return m;}
function profile(root,points,width,at,material=F.receiver,bevel=.002){const shape=new THREE.Shape();points.forEach(([z,y],i)=>i?shape.lineTo(-z,y):shape.moveTo(-z,y));shape.closePath();const g=new THREE.ExtrudeGeometry(shape,{depth:width,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:bevel,bevelThickness:bevel});g.translate(0,0,-width/2);g.rotateY(Math.PI/2);return part(root,g,material,at);}
function screw(root,x,y,z,r=.0035){cylinder(root,r,.002,[x,y,z],F.steel,'x',12);block(root,[.0023,.0009,r*1.35],[x+Math.sign(x)*.0012,y,z],F.recess,.00015);}
function rail(root,z0,z1,y=.066){
  block(root,[.023,.008,z0-z1],[0,y-.006,(z0+z1)/2],F.receiver,.0012);
  for(let z=z0-.006;z>z1;z-=.016)block(root,[.034,.007,.010],[0,y,z],F.steel,.001);
}
function grip(root,z=-.034){
  const g=profile(root,[[.003,-.036],[.034,-.05],[.061,-.147],[.047,-.162],[-.006,-.151],[-.027,-.053]],.039,[0,0,z],F.polymer,.005);
  for(const side of [-1,1]){
    const panel=block(root,[.003,.071,.040],[side*.023,-.108,z+.017],F.rubber,.0015);panel.rotation.x=-.22;
    for(let k=0;k<5;k++){const line=block(root,[.004,.002,.035],[side*.024,-.082-k*.011,z+.010+k*.002],F.polymer,.0006);line.rotation.x=-.22;}
    screw(root,side*.024,-.059,z+.003,.0026);
  }
  // A squared, radiused guard with open centre and a separate curved trigger.
  block(root,[.012,.008,.072],[0,-.092,z-.062],F.receiver,.002);
  block(root,[.012,.043,.009],[0,-.072,z-.097],F.receiver,.002);
  const trigger=profile(root,[[0,0],[-.003,-.014],[.001,-.027],[.008,-.03],[.004,-.025],[.003,-.012],[.006,0]],.006,[0,-.043,z-.062],F.steel,.001);
  return {grip:g,trigger};
}
function sights(root,L,{compact=false}={}){
  const rearZ=compact?-.035:-.03,frontZ=-L+.075;
  for(const z of [rearZ,frontZ]){
    block(root,[.035,.013,.026],[0,.079,z],F.receiver,.002);
    screw(root,.019,.079,z,.003);
  }
  // Rear peep is a real opening, with protective wings either side.
  ring(root,.0105,.0027,[0,.097,rearZ],F.steel);
  for(const x of [-.019,.019])block(root,[.005,.034,.019],[x,.094,rearZ],F.receiver,.002);
  for(const x of [-.016,.016])profile(root,[[-.012,0],[.009,0],[.007,.035],[-.004,.04],[-.010,.018]],.004,[x,.079,frontZ],F.receiver,.001);
  cylinder(root,.0022,.025,[0,.096,frontZ],F.edge,'y',8);block(root,[.005,.003,.005],[0,.111,frontZ],F.recess,.0006);
}
function stock(root,compact,hands){
  if(hands){cylinder(root,.016,.061,[0,.01,.031],F.receiver);return;}
  if(compact){
    for(const x of [-.027,.027])cylinder(root,.005,.19,[x,.022,.10],F.steel);
    profile(root,[[-.015,.035],[.019,.029],[.036,-.095],[.014,-.11],[-.013,-.087]],.052,[0,0,.19],F.polymer,.004);
    block(root,[.057,.141,.019],[0,-.035,.227],F.rubber,.004);
  }else{
    cylinder(root,.018,.13,[0,.009,.065],F.steel);for(let k=0;k<4;k++)ring(root,.018,.001,[0,.009,.018+k*.02],F.receiver);
    profile(root,[[-.06,.034],[.103,.034],[.12,-.087],[.096,-.105],[.017,-.077],[-.06,-.031]],.050,[0,0,.13],F.polymer,.005);
    block(root,[.056,.024,.147],[0,.04,.145],F.rubber,.006);
    block(root,[.059,.144,.019],[0,-.032,.251],F.rubber,.004);
    // Adjustment lever and a sling slot remain separate readable features.
    profile(root,[[0,0],[.058,0],[.048,-.012],[.008,-.012]],.029,[0,-.055,.12],F.receiver,.0015);
    for(const side of [-1,1])block(root,[.003,.011,.032],[side*.027,-.024,.195],F.recess,.002);
  }
}
function magazine(root,compact,short,bullpup){
  const group=new THREE.Group();group.name='weapon_magazine';group.position.set(0,-.12,bullpup?.052:-.17);group.rotation.x=compact?.15:.08;root.add(group);
  const bottom=short?-.062:-.105;
  profile(group,[[.029,.074],[-.029,.074],[-.032,-.025],[-.046,bottom],[.018,bottom+.002],[.032,-.02]],compact?.031:.040,[0,0,0],F.receiver,.003);
  block(group,[compact?.036:.045,.009,.071],[0,bottom-.004,-.012],F.polymer,.002);
  for(const side of [-1,1]){
    for(let k=0;k<3;k++)block(group,[.002,.105,.004],[side*(compact?.017:.021),-.008,-.021+k*.019],F.recess,.001);
    if(!compact)for(let k=0;k<3;k++)block(group,[.002,.004,.042],[side*.022,.014-k*.031,-.003],F.receiver,.001);
  }
  return group;
}
function receiver(root,compact){
  if(compact){
    cylinder(root,.030,.254,[0,.019,-.125],F.receiver);
    block(root,[.049,.045,.245],[0,-.012,-.117],F.receiver,.005);
    profile(root,[[.008,0],[-.226,0],[-.236,-.025],[-.202,-.057],[-.14,-.058],[-.125,-.034],[-.028,-.034]],.043,[0,-.015,0],F.polymer,.003);
    for(const side of [-1,1]){block(root,[.005,.023,.083],[side*.028,.012,-.13],F.recess,.003);block(root,[.006,.014,.058],[side*.029,.013,-.126],F.steel,.003);}
  }else{
    profile(root,[[.007,.039],[-.034,.049],[-.211,.049],[-.26,.028],[-.26,-.022],[-.186,-.032],[-.15,-.056],[-.087,-.048],[.007,-.024]],.057,[0,0,0],F.receiver,.003);
    profile(root,[[.005,-.024],[-.074,-.024],[-.088,-.044],[-.13,-.044],[-.14,-.086],[-.202,-.083],[-.209,-.024]],.051,[0,0,0],F.receiver,.002);
    // Recessed ejection port with a bright bolt only inside the cutout frame.
    block(root,[.002,.028,.081],[.031,.017,-.12],F.recess,.003);
    block(root,[.002,.013,.061],[.032,.021,-.121],F.steel,.002);
    cylinder(root,.0022,.076,[.034,.002,-.12],F.steel);block(root,[.006,.014,.012],[.036,.015,-.078],F.receiver,.002);
    cylinder(root,.011,.024,[.040,.020,-.04],F.receiver,'x',12);block(root,[.007,.012,.015],[.051,.020,-.04],F.rubber,.002);
    block(root,[.064,.005,.075],[0,.051,-.056],F.steel,.001);
  }
  for(const side of [-1,1]){
    for(const z of [-.026,-.19])screw(root,side*(compact?.029:.031),-.019,z);
    cylinder(root,.007,.003,[side*.033,-.029,-.061],F.steel,'x');const selector=block(root,[.005,.005,.025],[side*.036,-.032,-.05],F.receiver,.0015);selector.rotation.x=-.30;
    block(root,[.003,.011,.020],[side*.032,-.023,-.151],F.polymer,.002);
  }
  // Charging handle, rear latch and shallow machining lines.
  block(root,[.061,.009,.016],[0,.044,.002],F.steel,.002);
  for(const side of [-1,1])block(root,[.004,.002,.16],[side*.029,.036,-.126],F.edge,.0006);
}
function handguard(root,L,compact){
  const begin=compact?-.242:-.265,end=Math.max(-L+.075,-.62),len=begin-end;
  cylinder(root,.012,L-.22,[0,.023,-.22-(L-.22)/2],F.steel);
  cylinder(root,compact?.031:.034,.021,[0,.023,begin],F.receiver);
  // Open longitudinal beams and short collars create genuine ventilated gaps.
  for(const side of [-1,1]){
    block(root,[.010,.018,len],[side*.025,.044,(begin+end)/2],F.receiver,.003);
    block(root,[.009,.017,len],[side*.026,-.009,(begin+end)/2],F.receiver,.003);
    for(let z=begin-.022;z>end+.012;z-=.043){block(root,[.009,.045,.012],[side*.028,.018,z],F.receiver,.002);screw(root,side*.034,.006,z,.0023);}
    // Smaller attached textured grip panels do not hide every vent.
    if(len>.18)for(let k=0;k<2;k++)block(root,[.004,.028,.052],[side*.034,.014,begin-.072-k*.083],F.polymer,.003);
  }
  block(root,[.042,.009,len],[0,-.023,(begin+end)/2],F.polymer,.003);
  cylinder(root,.030,.016,[0,.023,end],F.receiver);
  for(const side of [-1,1])screw(root,side*.031,.020,end,.0025);
  rail(root,-.025,end,.063);
}
function muzzle(root,L,shotgun=false){
  const radius=shotgun?.015:.013;
  cylinder(root,radius,.056,[0,.023,-L+.004],F.steel);
  // Separate annular lip and recessed black bore: no solid cap on the muzzle.
  ring(root,radius-.001,.003,[0,.023,-L-.022],F.steel);
  cylinder(root,radius-.004,.002,[0,.023,-L-.020],F.recess);
  if(!shotgun){
    for(let k=0;k<4;k++){const angle=k*Math.PI/2;const p=block(root,[.006,.006,.023],[Math.cos(angle)*.013,.023+Math.sin(angle)*.013,-L+.003],F.recess,.001);p.rotation.z=angle;}
    ring(root,.014,.0015,[0,.023,-L+.029],F.edge);
  }
}
function shotgun(root,L,hands){
  profile(root,[[.015,.04],[-.035,.05],[-.237,.044],[-.264,.026],[-.256,-.034],[-.12,-.042],[-.072,-.03],[.012,-.025]],.052,[0,0,0],F.receiver,.004);
  block(root,[.002,.028,.09],[.029,.013,-.14],F.recess,.003);block(root,[.003,.018,.067],[.030,.016,-.148],F.steel,.002);
  for(const side of [-1,1])for(const z of [-.032,-.21])screw(root,side*.029,-.011,z,.003);
  cylinder(root,.015,L-.22,[0,.023,-.22-(L-.22)/2],F.steel);
  cylinder(root,.014,L-.25,[0,-.020,-.22-(L-.25)/2],F.receiver);
  ring(root,.015,.002,[0,-.02,-L+.035],F.steel);
  const pump=new THREE.Group();pump.name='weapon_pump';pump.position.set(0,-.012,-.41);root.add(pump);
  cylinder(pump,.031,.176,[0,0,0],F.polymer,'z',20);
  for(let i=0;i<9;i++)ring(pump,.030,.0023,[0,0,-.075+i*.019],F.rubber);
  for(const side of [-1,1])cylinder(root,.0035,.195,[side*.019,-.027,-.29],F.steel);
  grip(root,-.008);stock(root,false,hands);
  rail(root,-.045,-.215,.061);sights(root,L);muzzle(root,L,true);
  return {magazine:null,pump};
}

/** Detailed shared issued platforms. -Z is the firing axis, matching markers,
 * training actors, weapon cases and the original first-person hand rig. */
export function buildFieldWeapon(root,weapon,{hands=false}={}){
  const kind=weapon.kind,L=weapon.length,compact=kind==='compact',scope=['marksman','sniper'].includes(kind);
  let parts;
  if(kind==='shotgun')parts=shotgun(root,L,hands);
  else{
    receiver(root,compact);grip(root);handguard(root,L,compact);stock(root,compact,hands);muzzle(root,L);
    parts={magazine:magazine(root,compact,scope,kind==='burst'),pump:null};
    if(scope){
      for(const z of [-.065,-.205]){block(root,[.031,.025,.031],[0,.079,z],F.receiver,.002);ring(root,.026,.004,[0,.11,z],F.steel);}
      cylinder(root,.025,.263,[0,.11,-.143],F.receiver);cylinder(root,.034,.046,[0,.11,-.286],F.receiver);cylinder(root,.030,.035,[0,.11,.001],F.rubber);
      for(const z of [-.24,-.021])ring(root,.026,.002,[0,.11,z],F.rubber);
      cylinder(root,.026,.002,[0,.11,.020],F.recess);ring(root,.027,.002,[0,.11,.021],F.steel);
      cylinder(root,.015,.027,[0,.147,-.12],F.receiver,'y');for(let k=0;k<8;k++)ring(root,.015,.0008,[0,.139+k*.003,-.12],F.steel,'y');
      if(kind==='sniper'){cylinder(root,.004,.045,[.051,.005,-.035],F.steel,'x');part(root,new THREE.SphereGeometry(.013,14,10),F.polymer,[.075,.005,-.035]);}
    }else sights(root,L,{compact});
  }
  root.userData.weaponParts={magazine:parts.magazine?.name??null,pump:parts.pump?.name??null};root.userData.nativeMuzzle=new THREE.Vector3(0,.023,-L-.022);root.userData.detailedWeapon=true;
  return parts;
}
