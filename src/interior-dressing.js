import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// Small belongings sit on the furniture's real top surfaces. Nothing is
// scattered through circulation space; opaque floor baskets/boxes are the few
// additions that participate in collision. The world batches these meshes.
export function dressInterior({map,plan,shape,box,mat,material,label,addLight=()=>{}}){
 const counts={meshes:0,colliders:0,lights:0,omitted:0,categories:{}},anchors=[];
 const prefix='dressing_',halfPi=Math.PI/2;
 const palette={
  ...mat,
  linen:material(prefix+'linen','#b6b4a3','carpet',3),
  ochre:material(prefix+'ochre','#a18c62','carpet',2),
  burgundy:material(prefix+'burgundy','#735b53','carpet',2),
  teal:material(prefix+'teal','#65807a','carpet',3),
  cream:material(prefix+'ceramic','#c4c1b0','plaster'),
  coffee:material(prefix+'coffee','#76664e','plaster'),
  leather:material(prefix+'leather','#4b504a','carpet'),
  warmBulb:material(prefix+'warm_bulb','#dec491','plaster',1,.075),
  coolBulb:material(prefix+'cool_bulb','#b8d4cf','plaster',1,.065),
 };
 for(const name of ['cream','coffee']){const u=palette[name].uniforms;if(u?.uRoughness)u.uRoughness.value=name==='cream'?.33:.9;if(u?.uPhotoMix)u.uPhotoMix.value=0;}
 const print=makePrintMaterial(material);
 function emit(category,name,geometry,at,m=palette.cream,{rotation=0,collision=false}={}){
  const euler=Array.isArray(rotation)?new THREE.Euler(...rotation):new THREE.Euler(0,rotation,0);
  const matrix=new THREE.Matrix4().compose(new THREE.Vector3(...at),new THREE.Quaternion().setFromEuler(euler),new THREE.Vector3(1,1,1));
  geometry.computeBoundingBox();const bounds=geometry.boundingBox.clone().applyMatrix4(matrix);
  // An actor, collectible or extraction prompt always has breathing room.
  const safe=Object.values(plan.spots??{}).every(([x,z])=>Math.hypot(Math.max(bounds.min.x-x,0,x-bounds.max.x),Math.max(bounds.min.z-z,0,z-bounds.max.z))>=.7);
  if(!safe){geometry.dispose();counts.omitted++;return null;}
  const mesh=shape(prefix+name,geometry,at,m,{rotation,collision});
  counts.meshes++;counts.categories[category]=(counts.categories[category]??0)+1;if(collision)counts.colliders++;
  return mesh;
 }
 const block=(category,name,at,size,m,rotation=0,collision=false,bevel=.008)=>emit(category,name,bevel?new RoundedBoxGeometry(...size,1,Math.min(bevel,Math.min(...size)*.26)):new THREE.BoxGeometry(...size),at,m,{rotation,collision});
 const round=(category,name,at,r,height,m,collision=false)=>emit(category,name,new THREE.CylinderGeometry(r,r,height,16),at,m,{collision});
 const offset=(x,z,dx,dz,yaw=0)=>[x+dx*Math.cos(yaw)+dz*Math.sin(yaw),z-dx*Math.sin(yaw)+dz*Math.cos(yaw)];
 function tube(category,name,points,r,m){return emit(category,name,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),Math.max(8,points.length*3),r,5,false),[0,0,0],m);}
 function mark(kind,at){anchors.push({kind,at:[...at]});}
 function light(kind,at,color,room,radius=3){const zone=plan.rooms?.find(([id])=>id===room)?.[1];addLight({at:[...at],color:[...color],zone:zone?[...zone]:undefined,radius});counts.lights++;mark(kind,at);}
 function flatPrint(name,x,y,z,w,d,tile=0,yaw=0){
  const geo=printGeometry(w,d,tile);geo.rotateX(-halfPi);
  return emit('paper',name,geo,[x,y+.0015,z],print,{rotation:yaw});
 }
 function paper(x,y,z,{w=.21,d=.29,tile=0,yaw=0,sheets=1}={}){
  const thickness=.002*Math.max(1,sheets);
  block('paper','paper_edges',[x,y+thickness/2,z],[w,thickness,d],palette.paper,yaw,false,.0005);
  flatPrint('printed_paper',x,y+thickness,z,w,d,tile,yaw);mark('paper',[x,y,z]);
 }
 function book(x,y,z,{w=.17,d=.24,thickness=.035,yaw=0,color=palette.blue,tile=3}={}){
  block('books','book_pages',[x,y+thickness/2,z],[w-.009,thickness-.006,d-.006],palette.paper,yaw,false,.001);
  for(const sy of [.003,thickness-.003])block('books','book_cover',[x,y+sy,z],[w,.006,d],color,yaw,false,.001);
  const p=offset(x,z,-w/2+.004,0,yaw);block('books','book_spine',[p[0],y+thickness/2,p[1]],[.009,thickness,d],color,yaw,false,.001);
  flatPrint('book_jacket',x,y+thickness+.001,z,w-.015,d-.015,tile,yaw);mark('book',[x,y,z]);
 }
 function mug(x,y,z,{yaw=0,color=palette.cream,filled=true}={}){
  const pts=[[.025,0],[.041,.006],[.044,.077],[.041,.085],[.035,.085],[.034,.017],[.025,.014]].map(([a,b])=>new THREE.Vector2(a,b));
  emit('tableware','mug',new THREE.LatheGeometry(pts,18),[x,y,z],color,{rotation:yaw});
  const path=[[-.035,.064,0],[-.065,.063,0],[-.072,.037,0],[-.06,.017,0],[-.039,.021,0]].map(([dx,dy,dz])=>{const p=offset(x,z,dx,dz,yaw);return [p[0],y+dy,p[1]];});tube('tableware','mug_handle',path,.007,color);
  if(filled)round('tableware','tea',[x,y+.069,z],.034,.001,palette.coffee);
  mark('mug',[x,y,z]);
 }
 function plate(x,y,z,{r=.105,rotation=0}={}){
  const pts=[[0,.003],[r*.7,.003],[r*.86,.007],[r,.018],[r,.025],[r*.86,.013],[r*.7,.009],[0,.009]].map(([a,b])=>new THREE.Vector2(a,b));
  return emit('tableware','plate',new THREE.LatheGeometry(pts,20),[x,y,z],palette.cream,{rotation});
 }
 function ring(x,y,z,r=.035,yaw=0){const geo=new THREE.RingGeometry(r-.0025,r+.0025,24,1,0,5.6);const p=geo.attributes.position;for(let i=0;i<p.count;i++){const a=Math.atan2(p.getY(i),p.getX(i)),s=1+.025*Math.sin(a*7);p.setXY(i,p.getX(i)*s,p.getY(i)*s);}geo.rotateX(-halfPi);emit('stains','cup_ring',geo,[x,y+.001,z],palette.coffee,{rotation:yaw});}
 function pen(x,y,z,yaw=0){const a=offset(x,z,0,-.065,yaw),b=offset(x,z,0,.065,yaw);tube('paper','pen',[[a[0],y+.006,a[1]],[b[0],y+.006,b[1]]],.004,palette.dark);}
 function bottle(x,y,z,{color=palette.white,height=.16,pump=false}={}){
  const pts=[[0,0],[.033,0],[.036,height*.64],[.027,height*.80],[.013,height*.85],[.013,height]].map(([a,b])=>new THREE.Vector2(a,b));
  emit('supplies','bottle',new THREE.LatheGeometry(pts,14),[x,y,z],color);
  round('supplies','bottle_cap',[x,y+height+.006,z],.017,.012,palette.dark);
  if(pump){round('supplies','pump_stem',[x,y+height+.025,z],.006,.03,palette.metal);block('supplies','pump_head',[x+.013,y+height+.042,z],[.05,.012,.018],palette.white);}
  mark('bottle',[x,y,z]);
 }
 function towel(x,y,z,w=.24,d=.27,color=palette.linen,yaw=0){
  for(let i=0;i<2;i++)block('fabric','folded_towel',[x,y+.019+i*.036,z],[w,.036,d],color,yaw,false,.015);
  for(const dz of [-d*.32,d*.32]){const p=offset(x,z,0,dz,yaw);block('fabric','towel_border',[p[0],y+.074,p[1]],[w-.015,.003,.018],palette.cream,yaw,false,.001);}
  mark('towel',[x,y,z]);
 }
 function photo(x,y,z,{yaw=0,w=.25,h=.20,tile=5,standing=false}={}){
  const cy=standing?y+h/2+.013:y;
  block('personal','photo_frame',[x,cy,z],[w,h,.025],palette.darkwood,yaw,false,.002);
  const face=offset(x,z,0,.014,yaw);emit('personal','photo',printGeometry(w-.03,h-.03,tile),[face[0],cy,face[1]],print,{rotation:yaw});
  if(standing){const back=offset(x,z,0,-.044,yaw);block('personal','frame_stand',[back[0],y+.025,back[1]],[w*.60,.05,.09],palette.darkwood,yaw,false,.002);}
  mark('photo',[x,y,z]);
 }
 function shoe(x,z,yaw=0){block('personal','shoe_sole',[x,.016,z],[.105,.028,.245],palette.dark,yaw,false,.025);block('personal','shoe_upper',[x,.062,z-.008],[.098,.075,.21],palette.leather,yaw,false,.035);const p=offset(x,z,0,.055,yaw);block('personal','shoe_opening',[p[0],.096,p[1]],[.063,.008,.064],palette.dark,yaw,false,.015);mark('shoe',[x,0,z]);}
 function coat(x,y,z,yaw=0,color=palette.burgundy){
  const outline=new THREE.Shape();outline.moveTo(-.07,0);outline.lineTo(-.19,-.055);outline.lineTo(-.30,-.32);outline.lineTo(-.22,-.36);outline.lineTo(-.15,-.19);outline.lineTo(-.14,-.66);outline.quadraticCurveTo(0,-.71,.15,-.66);outline.lineTo(.15,-.19);outline.lineTo(.23,-.34);outline.lineTo(.30,-.30);outline.lineTo(.19,-.055);outline.lineTo(.07,0);outline.lineTo(.04,-.05);outline.lineTo(-.04,-.05);outline.closePath();
  emit('fabric','hanging_coat',new THREE.ExtrudeGeometry(outline,{depth:.025,bevelEnabled:true,bevelThickness:.008,bevelSize:.008,bevelSegments:1,curveSegments:5}),[x,y,z],color,{rotation:yaw});
  const face=offset(x,z,0,.04,yaw);block('fabric','coat_seam',[face[0],y-.34,face[1]],[.008,.55,.006],palette.leather,yaw,false,0);
  const hook=offset(x,z,0,-.013,yaw);emit('personal','coat_hook',new THREE.TorusGeometry(.026,.005,5,12,Math.PI*1.6),[hook[0],y+.023,hook[1]],palette.metal,{rotation:yaw});mark('coat',[x,y,z]);
 }
 function basket(x,z){
  const points=[[.20,.025],[.24,.39],[.255,.41],[.255,.435],[.233,.435],[.221,.395],[.183,.04]].map(([a,b])=>new THREE.Vector2(a,b));
  emit('laundry','laundry_basket',new THREE.LatheGeometry(points,20),[x,0,z],palette.linen,{collision:true});
  for(let i=0;i<16;i++){const a=i/16*Math.PI*2;block('laundry','basket_slot',[x+Math.sin(a)*.234,.26,z+Math.cos(a)*.234],[.017,.19,.007],palette.dark,a,false,.003);}
  block('laundry','laundry_bundle',[x,.41,z],[.34,.13,.32],palette.cloth,-.18,false,.05);towel(x+.04,.46,z+.01,.22,.26,palette.cream,.13);mark('basket',[x,0,z]);
 }
 function lamp(x,y,z,{room,yaw=0,height=.50,color=[.065,.05,.03],cool=false,radius=3}={}){
  round('lighting','task_lamp_base',[x,y+.012,z],.088,.024,palette.dark);
  const top=offset(x,z,.105,.025,yaw),bend=offset(x,z,.025,.015,yaw);
  tube('lighting','task_lamp_stem',[[x,y+.023,z],[x,y+height*.43,z],[bend[0],y+height*.75,bend[1]],[top[0],y+height-.015,top[1]]],.012,palette.metal);
  const profile=[[.102,-.067],[.105,-.058],[.045,.063],[.036,.065]].map(([a,b])=>new THREE.Vector2(a,b));
  emit('lighting','task_lamp_shade',new THREE.LatheGeometry(profile,18),[top[0],y+height-.08,top[1]],cool?palette.white:palette.ochre);
  round('lighting','task_lamp_bulb',[top[0],y+height-.142,top[1]],.079,.006,cool?palette.coolBulb:palette.warmBulb);
  light('task_lamp',[top[0],y+height-.153,top[1]],color,room,radius);mark('lamp_base',[x,y,z]);
 }
 function floorLamp(x,z,{room,color=[.07,.048,.027],cool=false}={}){
  round('lighting','floor_lamp_base',[x,.025,z],.17,.05,palette.dark,true);round('lighting','floor_lamp_stem',[x,.77,z],.014,1.49,palette.metal);
  const profile=[[.22,-.15],[.224,-.14],[.14,.15],[.135,.15]].map(([a,b])=>new THREE.Vector2(a,b));
  emit('lighting','floor_lamp_shade',new THREE.LatheGeometry(profile,20),[x,1.61,z],cool?palette.white:palette.linen);
  round('lighting','floor_lamp_diffuser',[x,1.465,z],.19,.008,cool?palette.coolBulb:palette.warmBulb);light('floor_lamp',[x,1.45,z],color,room,3.5);
 }
 function strip(x,y,z,{width=.68,room,color=[.045,.055,.05],yaw=0,upperCabinet=false}={}){
  if(upperCabinet){
   // Fitted above the worktop: the casing meets the light rail, and two
   // separate doors have a recessed center reveal and usable metal pulls.
   const cabinetWidth=width+.13,centerY=y+.2575;
   block('lighting','upper_cabinet',[x,centerY,z],[cabinetWidth,.48,.29],palette.white,yaw,false,.008);
   const seam=offset(x,z,0,.157,yaw);
   block('lighting','upper_cabinet_seam',[seam[0],centerY,seam[1]],[.006,.44,.004],palette.dark,yaw,false,.001);
   for(const side of [-1,1]){
    const front=offset(x,z,side*cabinetWidth*.25,.153,yaw);
    block('lighting','upper_cabinet_door',[front[0],centerY,front[1]],[cabinetWidth*.5-.012,.445,.018],palette.white,yaw,false,.004);
    const pull=offset(x,z,side*.045,.189,yaw);
    for(const dy of [-.055,.055])block('lighting','upper_cabinet_handle_mount',[pull[0],centerY+dy,pull[1]-.009*Math.cos(yaw)],[.014,.014,.035],palette.metal,yaw,false,.002);
    block('lighting','upper_cabinet_handle',[pull[0],centerY,pull[1]],[.012,.135,.015],palette.metal,yaw,false,.004);
   }
  }
  block('lighting','task_strip_frame',[x,y,z],[width,.035,.085],palette.metal,yaw,false,.003);
  block('lighting','task_strip_diffuser',[x,y-.021,z],[width-.05,.007,.065],palette.coolBulb,yaw,false,.001);light('task_strip',[x,y-.045,z],color,room,3.3);
 }
 function dryingRack(x,y,z){
  block('tableware','dish_drainer',[x,y+.012,z],[.43,.024,.29],palette.dark,0,false,.012);
  for(const dx of [-.2,.2])block('tableware','rack_edge',[x+dx,y+.05,z],[.012,.075,.28],palette.metal,0,false,.003);
  for(let i=0;i<6;i++){const dz=-.11+i*.044;block('tableware','rack_slot',[x,y+.075,z+dz],[.4,.008,.008],palette.metal,0,false,.002);}
  for(const dz of [-.067,.02,.105])plate(x,y+.13,z+dz,{r:.102,rotation:[halfPi,0,0]});mark('drying_rack',[x,y,z]);
 }
 function tray(x,y,z,{medical=false}={}){
  block('supplies','tray_base',[x,y+.009,z],[.30,.018,.22],medical?palette.metal:palette.dark,0,false,.008);
  for(const dx of [-.145,.145])block('supplies','tray_edge',[x+dx,y+.029,z],[.012,.045,.22],medical?palette.metal:palette.dark,0,false,.003);
  for(const dz of [-.105,.105])block('supplies','tray_edge',[x,y+.029,z+dz],[.29,.045,.012],medical?palette.metal:palette.dark,0,false,.003);
  mark('tray',[x,y,z]);
 }
 function gloves(x,y,z){
  block('clinical','glove_box',[x,y+.033,z],[.18,.066,.11],palette.blue,0,false,.005);
  block('clinical','glove_slot',[x,y+.068,z],[.10,.003,.025],palette.dark,0,false,.006);
  block('clinical','glove_palm',[x+.01,y+.073,z-.038],[.055,.008,.072],palette.linen,-.12,false,.012);
  for(let i=0;i<4;i++)block('clinical','glove_finger',[x-.011+i*.013,y+.073,z-.086-(i===1||i===2?.009:0)],[.011,.008,.043],palette.linen,.04*(i-1),false,.004);
  mark('glove_box',[x,y,z]);
 }
 function trolley(x,z){
  for(const y of [.27,.76]){block('clinical','trolley_tray',[x,y,z],[.49,.035,.40],palette.metal,0,true,.012);for(const dx of [-.235,.235])block('clinical','trolley_lip',[x+dx,y+.035,z],[.012,.07,.39],palette.metal,0,false,.003);}
  for(const dx of [-.21,.21])for(const dz of [-.16,.16]){block('clinical','trolley_leg',[x+dx,.41,z+dz],[.022,.72,.022],palette.metal);emit('clinical','trolley_wheel',new THREE.CylinderGeometry(.045,.045,.025,10),[x+dx,.06,z+dz],palette.dark,{rotation:[0,0,halfPi]});}
  towel(x,.78,z,.25,.25,palette.linen);bottle(x+.17,.78,z+.07,{height:.13});mark('trolley',[x,0,z]);
 }
 function curtain(x,y,z,w=.62,h=1.68){
  const geo=new THREE.PlaneGeometry(w,h,20,5),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){const u=(p.getX(i)/w+.5);p.setZ(i,Math.sin(u*Math.PI*12)*.026);if(p.getY(i)<-h*.48)p.setY(i,p.getY(i)+.018*Math.sin(u*Math.PI*6));}geo.computeVertexNormals();
  emit('fabric','privacy_curtain',geo,[x,y,z],palette.teal);
  block('fabric','curtain_track',[x,y+h/2+.10,z],[w+.20,.018,.025],palette.metal);
  for(let i=0;i<7;i++)emit('fabric','curtain_ring',new THREE.TorusGeometry(.021,.004,5,10),[x-w*.45+i*w*.15,y+h/2+.055,z],palette.white,{rotation:[halfPi,0,0]});mark('curtain',[x,y,z]);
 }
 function carton(x,y,z,w=.43,d=.37,h=.30,yaw=0){
  block('storage','archive_box',[x,y+h/2,z],[w,h,d],palette.ochre,yaw,true,.004);
  block('storage','box_lid',[x,y+h+.009,z],[w+.012,.018,d+.012],palette.linen,yaw,false,.003);
  const p=offset(x,z,0,-d/2-.003,yaw);const g=printGeometry(w*.45,h*.32,8);emit('storage','box_label',g,[p[0],y+h*.58,p[1]],print,{rotation:yaw+Math.PI});mark('carton',[x,y,z]);
 }
 function sticky(x,y,z,tile=4,yaw=Math.PI){emit('paper','sticky_note',printGeometry(.067,.065,tile),[x,y,z],print,{rotation:yaw});}

 if(map.id==='apartment'){
  // A lived-in sitting room: last night's tea, an unfinished book and shoes.
  block('fabric','living_rug',[1.85,.012,4.30],[1.65,.012,1.55],palette.burgundy,0,false,.004);
  for(const z of [3.56,5.04])block('fabric','rug_border',[1.85,.019,z],[1.57,.003,.045],palette.ochre,0,false,.001);
  mug(1.91,.42,4.08,{yaw:.4});ring(1.88,.42,3.88,.039,.2);plate(2.36,.42,4.02,{r:.10});paper(2.12,.42,3.86,{w:.16,d:.20,tile:1,yaw:-.12});pen(2.17,.424,3.84,.7);
  block('personal','remote',[2.49,.432,3.83],[.045,.024,.145],palette.dark,.08,false,.009);
  for(let i=0;i<3;i++)block('personal','remote_button',[2.487,.446,3.795+i*.025],[.023,.003,.008],palette.trim,.08,false,.001);
  shoe(.48,5.37,.08);shoe(.63,5.33,-.06);coat(4.25,1.65,2.12,0);photo(.13,1.62,4.5,{yaw:halfPi,w:.39,h:.30,tile:5});
  floorLamp(3.94,5.45,{room:'living'});
  // Bedside light, laundry and a domestic bathroom. Nothing occupies the exit.
  lamp(2.68,.53,9.79,{room:'bedroom',height:.65,yaw:Math.PI,color:[.058,.04,.025],radius:3.5});basket(4.86,6.72);
  photo(.13,1.52,7.1,{yaw:halfPi,w:.29,h:.23,tile:6});photo(13.87,1.58,7.05,{yaw:-halfPi,w:.32,h:.25,tile:5});
  towel(4.94,.86,12.50,.37,.32,palette.teal);bottle(4.70,.86,12.56,{height:.23,color:palette.blue});
  for(let i=0;i<3;i++)plate(9.05,.86+i*.015,2.35,{r:.105});dryingRack(10.12,.86,2.35);mug(11.04,.86,2.36,{filled:false});
  block('tableware','cutting_board',[11.48,.874,2.35],[.24,.025,.30],palette.wood,-.07,false,.015);bottle(11.67,.86,2.39,{height:.20,color:palette.ochre});
  strip(11.3,1.48,2.31,{room:'kitchen',upperCabinet:true,width:.79,color:[.042,.05,.042]});
  mug(10.18,.75,5.20,{yaw:-.3});paper(10.65,.75,5.22,{w:.25,d:.24,tile:1,yaw:.13});
  bottle(8.60,.95,9.55,{height:.13,pump:true});block('fabric','towel_rail',[9.05,1.25,9.86],[.52,.025,.055],palette.metal);const cloth=new THREE.PlaneGeometry(.31,.43,8,3);const cp=cloth.attributes.position;for(let i=0;i<cp.count;i++)cp.setZ(i,Math.sin(cp.getX(i)*55)*.014);cloth.computeVertexNormals();emit('fabric','bath_towel',cloth,[9.05,1.04,9.82],palette.linen,{rotation:Math.PI});
  // Desk light and a framed personal photograph rather than another workstation.
  lamp(8.62,.77,12.61,{room:'study',height:.52,color:[.065,.05,.031]});paper(8.65,.77,12.27,{w:.25,d:.22,tile:0,yaw:-.08});pen(8.70,.776,12.27,.2);photo(9.66,.77,12.55,{standing:true,yaw:Math.PI,w:.19,h:.15,tile:6});
  book(12.48,1.5175,12.61,{w:.18,d:.25,tile:3,yaw:.04});
 }else if(map.id==='clinic'){
  // Reception is a working desk, with intake forms and a visitor's forgotten bag.
  paper(1.53,.77,1.15,{w:.25,d:.27,tile:2,sheets:5,yaw:-.06});pen(1.63,.783,1.13,.2);bottle(2.58,.77,1.40,{height:.15,pump:true});
  lamp(1.42,.77,1.46,{room:'waiting',height:.48,color:[.058,.062,.052],cool:true,radius:3});
  block('paper','brochure_holder',[2.86,1.27,1.73],[.30,.14,.10],palette.white,0,false,.004);for(let i=0;i<3;i++)emit('paper','brochure',printGeometry(.08,.13,7),[2.77+i*.09,1.31,1.787],print);
  block('personal','patient_bag',[.65,.62,4.19],[.28,.22,.22],palette.leather,halfPi,false,.035);emit('personal','bag_handle',new THREE.TorusGeometry(.066,.009,6,14,Math.PI),[.65,.76,4.19],palette.leather,{rotation:halfPi});
  // Actual worktops: exam lamp, glove dispenser, hand gel and used forms.
  lamp(9.97,.77,3.86,{room:'exam1',height:.51,color:[.053,.069,.075],cool:true,radius:3.2});tray(10.02,.77,3.52,{medical:true});paper(10.02,.797,3.52,{w:.20,d:.15,tile:2,sheets:2});gloves(11.00,.77,3.50);bottle(8.40,.95,.54,{height:.15,pump:true});
  curtain(11.33,1.34,4.35,.58,1.70);block('clinical','sharps_bin',[11.86,1.15,5.48],[.20,.31,.25],palette.ochre);block('clinical','sharps_lid',[11.84,1.32,5.48],[.25,.035,.28],palette.red);bottle(8.40,.95,6.70,{height:.15,pump:true});
  floorLamp(.57,12.30,{room:'treatment',color:[.043,.063,.069],cool:true});trolley(4.47,10.65);towel(4.78,1.90,11.94,.30,.29,palette.linen);
  tray(6.48,.77,12.39,{medical:true});gloves(7.54,.77,12.34);paper(6.55,.797,12.40,{w:.20,d:.16,tile:2,sheets:3});bottle(9.57,.95,12.36,{height:.16,pump:true});
  strip(14.83,1.67,12.79,{room:'service',width:.64,color:[.045,.057,.065]});
  carton(11.24,0,12.47,.43,.39,.31);carton(11.26,.328,12.47,.40,.37,.28,.05);bottle(14.35,.76,6.76,{height:.16,color:palette.blue});
 }else if(map.id==='office'){
  // Reception still has the sign-in sheet and a small tray of visitor passes.
  paper(1.21,.77,1.02,{w:.25,d:.28,tile:0,sheets:4,yaw:.06});pen(1.28,.781,1.02,-.2);tray(2.19,.77,.98);paper(2.18,.797,.98,{w:.16,d:.09,tile:8});
  // Each account desk belongs to someone; repeated furniture, different habits.
  for(const [i,x]of [1.4,4.0,6.6].entries()){
   paper(x-.47,.77,11.44,{w:.23,d:.27,tile:i===1?1:0,sheets:i===1?8:3,yaw:(i-1)*.07});pen(x-.4,.79,11.42,.25);
   if(i!==1)mug(x+.47,.77,11.23,{yaw:.5+i,color:i?palette.teal:palette.cream});
   ring(x+.47,.77,11.46,.036,i);sticky(x+.40,1.07,11.639,4);sticky(x+.30,.93,11.639,9);
   tube('cables','desk_cable',[[x+.20,.79,11.75],[x+.25,.54,11.83],[x+.28,.08,11.84],[x-.13,.022,11.93]],.007,palette.dark);
  }
  lamp(.94,.77,11.73,{room:'workroom',height:.51,color:[.065,.053,.033],radius:3.8});lamp(6.13,.77,11.72,{room:'workroom',height:.49,color:[.06,.055,.042],radius:3.7});
  coat(4.0,1.02,10.87,Math.PI,palette.leather);carton(6.32,0,11.58,.32,.34,.26);book(4.42,.77,11.28,{w:.18,d:.23,tile:3,yaw:-.12,color:palette.burgundy});
  // A meeting ended abruptly: papers remain, cups have left rings.
  paper(8.72,.75,2.62,{w:.28,d:.31,tile:1,sheets:3,yaw:.12});paper(7.94,.75,2.90,{w:.21,d:.17,tile:0,yaw:-.2});pen(8.80,.759,2.64,.8);
  mug(8.12,.75,2.30,{yaw:-.4});mug(9.44,.75,2.84,{yaw:1.2,filled:false});ring(9.18,.75,2.31,.04,.4);book(9.35,.75,2.35,{w:.20,d:.27,tile:3,yaw:.08});
  // Boxes beside records shelves, not in the corridor or the target's spot.
  carton(12.48,0,.71,.46,.39,.32);carton(12.50,.338,.72,.42,.36,.28,-.06);paper(14.23,1.9375,.38,{w:.24,d:.28,tile:0,sheets:8});
  paper(6.80,1.125,7.29,{w:.23,d:.26,tile:0,sheets:6});carton(6.29,0,7.40,.32,.39,.22);
  // Director's lamp and photograph; a warmer pool over the practical desk.
  lamp(9.81,.77,11.63,{room:'director',height:.54,color:[.073,.054,.032],radius:3.5});paper(9.82,.77,11.29,{w:.23,d:.24,tile:1,sheets:4,yaw:.08});photo(10.85,.77,11.59,{standing:true,yaw:Math.PI,w:.22,h:.18,tile:5});
  strip(15.5,1.60,11.98,{room:'service',width:.69,color:[.055,.058,.044]});mug(14.95,.87,11.71,{filled:false});mug(16.04,.87,11.62,{yaw:.5});bottle(15.93,.87,11.83,{height:.14,color:palette.coffee});ring(15.03,.87,11.52,.033,.5);
 }
 return {counts,anchors};
}

// Shared print atlas: sparse, ordinary documents and personal photographs.
// The deterministic DataTexture fallback keeps geometry tests independent of DOM.
function makePrintMaterial(material){
 let texture;
 if(typeof document!=='undefined'){
  try{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;const g=canvas.getContext('2d');
   if(g){
    const headings=['VISITOR REGISTER','MORROW / ACCOUNT','PATIENT NOTES','THE EVERYDAY','FRIDAY / 14:30','COAST','AFTERNOON','NORTHLINE','ARCHIVE / 2025','CALL M.'];
    for(let cell=0;cell<16;cell++){
     const x=cell%4*256,y=Math.floor(cell/4)*256;g.save();g.translate(x,y);g.fillStyle=cell===4||cell===9?'#c4b477':cell===3?'#68777a':'#d8d3c3';g.fillRect(0,0,256,256);
     if(cell===5||cell===6){
      g.fillStyle=cell===5?'#a2b6b4':'#bec0a7';g.fillRect(0,0,256,140);g.fillStyle=cell===5?'#7d958f':'#8c9a7f';g.fillRect(0,140,256,116);
      g.fillStyle='#c8c4ad';g.beginPath();g.moveTo(0,154);g.lineTo(90,137);g.lineTo(256,180);g.lineTo(256,256);g.lineTo(0,256);g.fill();
      for(const [px,py,r]of [[86,126,14],[126,115,17],[164,135,12]]){g.fillStyle='#716a59';g.beginPath();g.arc(px,py,r,0,Math.PI*2);g.fill();g.fillStyle=px===126?'#66716e':'#90866e';g.fillRect(px-r,py+r-3,r*2,55);}
      g.strokeStyle='#dfd7bf';g.lineWidth=12;g.strokeRect(6,6,244,244);
     }else{
      g.fillStyle=cell===3?'#d1cebb':'#58615a';g.font='600 14px monospace';g.fillText(headings[cell]??'FILE COPY',19,29);g.fillRect(19,42,218,2);
      for(let i=0;i<9;i++){g.globalAlpha=i%3===0?.5:.28;g.fillRect(20,60+i*18,120+(i*29+cell*13)%91,2);if(cell===2){g.strokeStyle='#7b8980';g.strokeRect(21,55+i*18,7,7);}}
      g.globalAlpha=.8;g.font='10px monospace';g.fillText(cell===3?'SECOND EDITION':'PRIVATE / RETAIN COPY',20,235);
      if(cell===4||cell===9){g.globalAlpha=.35;g.fillStyle='#7e6546';g.fillRect(84,0,89,12);}
     }
     g.restore();
    }
    texture=new THREE.CanvasTexture(canvas);
   }
  }catch{/* A headless geometry audit intentionally has no canvas painter. */}
 }
 if(!texture){const data=new Uint8Array(16*16*4);for(let i=0;i<256;i++){const stripe=i%16>2&&i%16<13&&Math.floor(i/16)%3===0;data.set(stripe?[143,147,131,255]:[207,203,185,255],i*4);}texture=new THREE.DataTexture(data,16,16);texture.needsUpdate=true;}
 texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;
 const m=material('dressing_print','#d5d1bc');m.userData.label=true;
 for(const name of ['tBase','tPattern'])if(m.uniforms?.[name])m.uniforms[name].value=texture;
 if(m.uniforms?.uPhotoMix)m.uniforms.uPhotoMix.value=0;if(m.uniforms?.uNormal)m.uniforms.uNormal.value=0;if(m.uniforms?.uRoughness)m.uniforms.uRoughness.value=.88;
 return m;
}
function printGeometry(w,h,tile){const geo=new THREE.PlaneGeometry(w,h),uv=geo.attributes.uv,x=tile%4,y=Math.floor(tile/4);for(let i=0;i<uv.count;i++)uv.setXY(i,(x+.025+uv.getX(i)*.95)/4,1-(y+.025+(1-uv.getY(i))*.95)/4);return geo;}
