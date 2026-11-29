import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Purpose-built commercial equipment and small motel belongings. Large items
 * occupy room edges; separate small objects never add navigation obstacles. */
export function furnishContractSite({map,plan,shape,box,mat,material,label,addLight,furniture}){
 const counts={meshes:0,colliders:0,lights:0,omitted:0,categories:{}},anchors=[];
 const linen=material('site_linen','#c2bdaa','carpet',3),faded=material('site_faded','#8f9a92','carpet',2),burgundy=material('site_burgundy','#79584c','carpet',3),cream=material('site_ceramic','#c8c7b9'),bulb=material('site_bulb','#dcc6a1','plaster',1,.06),rubber=mat.dark;
 const mark=(kind,at)=>anchors.push({kind,at:[...at]});
 function emit(category,name,geometry,at,m=mat.white,options={}){
  const collision=options.collision??false;counts.meshes++;counts.categories[category]=(counts.categories[category]??0)+1;if(collision)counts.colliders++;
  return shape('site_'+name,geometry,at,m,{...options,collision});
 }
 const block=(category,name,at,size,m=mat.white,{radius=.006,...options}={})=>emit(category,name,radius?new RoundedBoxGeometry(...size,1,Math.min(radius,Math.min(...size)*.25)):new THREE.BoxGeometry(...size),at,m,options);
 const round=(category,name,at,r,height,m=mat.metal,options={})=>emit(category,name,new THREE.CylinderGeometry(r,r,height,16),at,m,options);
 const local=(x,z,dx,dz,yaw)=>[x+dx*Math.cos(yaw)+dz*Math.sin(yaw),z-dx*Math.sin(yaw)+dz*Math.cos(yaw)];
 function unit(x,z,yaw=0){
  const at=([dx,y,dz])=>{const p=local(x,z,dx,dz,yaw);return [p[0],y,p[1]];};
  return {at,block:(category,name,p,size,m,options={})=>block(category,name,at(p),size,m,{...options,rotation:yaw}),part:(category,name,geo,p,m,options={})=>emit(category,name,geo,at(p),m,{...options,rotation:yaw})};
 }
 function folded(x,y,z,w=.35,d=.30,color=linen){
  for(let i=0;i<3;i++)block('fabric','folded_linen',[x+(i%2)*.008,y+.022+i*.044,z],[w,.045,d],color,{radius:.015});
  for(const dx of [-w*.30,w*.30])block('fabric','linen_border',[x+dx,y+.133,z],[.018,.003,d-.012],cream);mark('folded-linen',[x,y,z]);
 }
 function bottle(x,y,z,color=mat.blue){
  block('supplies','detergent_bottle',[x,y+.11,z],[.105,.22,.075],color,{radius:.025});round('supplies','bottle_cap',[x,y+.234,z],.022,.026,mat.white);block('supplies','bottle_label',[x,y+.12,z-.039],[.073,.09,.003],mat.paper);mark('detergent',[x,y,z]);
 }
 function paper(x,y,z,w=.21,d=.29){
  block('paper','paper_stack',[x,y+.008,z],[w,.016,d],mat.paper);for(let i=0;i<7;i++)block('paper','printed_line',[x,y+.017,z-d*.32+i*d*.085],[w*(i%3===0?.75:.53),.001,.003],mat.trim);mark('paper',[x,y,z]);
 }
 function mug(x,y,z){
  round('tableware','mug',[x,y+.04,z],.035,.08,cream);round('tableware','tea',[x,y+.081,z],.029,.002,mat.darkwood);emit('tableware','mug_handle',new THREE.TorusGeometry(.023,.006,5,12),[x+.037,y+.045,z],cream);mark('mug',[x,y,z]);
 }
 function lamp(x,y,z,room){
  round('lighting','lamp_base',[x,y+.016,z],.09,.032,mat.dark);round('lighting','lamp_stem',[x,y+.20,z],.012,.35,mat.metal);
  emit('lighting','lamp_shade',new THREE.CylinderGeometry(.10,.145,.20,16,1,true),[x,y+.405,z],linen);round('lighting','lamp_bulb',[x,y+.33,z],.035,.065,bulb);
  const zone=plan.rooms.find(([id])=>id===room)?.[1];addLight({at:[x,y+.34,z],color:[.062,.042,.021],zone,radius:3.3,kind:'task'});counts.lights++;mark('lamp',[x,y,z]);
 }
 function washer(x,z,yaw=0,{dryer=false,stack=0,number=1}={}){
  const f=unit(x,z,yaw),base=stack*1.075;
  f.block('machines',dryer?'dryer':'washer',[0,base+.51,0],[.86,1.02,.79],mat.white,{collision:true,radius:.018});
  f.block('machines','machine_toe',[0,base+.06,-.406],[.77,.105,.025],mat.dark);
  f.block('machines','machine_control',[0,base+.91,-.405],[.77,.14,.026],mat.metal);
  f.block('machines','machine_display',[-.19,base+.91,-.422],[.18,.057,.006],mat.screen);
  for(let i=0;i<3;i++)f.block('machines','display_digit',[-.24+i*.045,base+.912,-.427],[.025,.025,.002],mat.glass);
  f.part('machines','selector',new THREE.CylinderGeometry(.036,.036,.018,14).rotateX(Math.PI/2),[.17,base+.91,-.427],mat.dark);
  f.block('machines','coin_slot',[.29,base+.91,-.426],[.012,.058,.008],rubber);
  f.part('machines','drum_rim',new THREE.TorusGeometry(.272,.027,7,24),[0,base+.49,-.414],mat.metal);
  f.part('machines','drum_gasket',new THREE.TorusGeometry(.235,.016,6,24),[0,base+.49,-.434],rubber);
  f.part('machines','drum_glass',new THREE.CylinderGeometry(.22,.22,.014,24).rotateX(Math.PI/2),[0,base+.49,-.431],mat.glass);
  for(let i=0;i<3;i++)f.block('fabric','visible_wash',[Math.sin(i*2)*.07,base+.43+i*.028,-.443],[.19,.065,.012],i%2?linen:faded,{radius:.022});
  f.block('machines','drum_handle',[.24,base+.49,-.461],[.034,.14,.034],mat.dark,{radius:.01});
  const p=f.at([.28,base+.715,-.432]);label(String(number).padStart(2,'0'),p,yaw,.10,.06);
  mark(dryer?'dryer':'washing-machine',[x,base,z]);
 }
 function suitcase(x,z,yaw=0){
  const f=unit(x,z,yaw);f.block('luggage','suitcase',[0,.24,0],[.42,.48,.22],burgundy,{collision:true,radius:.03});
  for(const xx of [-.16,.16])f.block('luggage','case_seam',[xx,.24,-.117],[.012,.39,.005],mat.dark);
  for(const xx of [-.12,.12])f.block('luggage','case_handle_rail',[xx,.64,.06],[.012,.40,.014],mat.metal);
  f.block('luggage','case_handle',[0,.835,.06],[.27,.028,.035],mat.dark);mark('suitcase',[x,0,z]);
 }
 function hanging(x,y,z,yaw=0){
  const f=unit(x,z,yaw);f.block('personal','hanging_jacket',[0,y-.28,0],[.31,.55,.045],faded,{radius:.025});
  for(const side of [-1,1])f.block('personal','jacket_sleeve',[side*.20,y-.23,0],[.11,.43,.042],faded,{radius:.018});
  f.block('personal','jacket_zip',[0,y-.27,-.027],[.008,.48,.004],mat.dark);mark('coat',[x,y,z]);
 }
 function clock(x,y,z){
  emit('personal','wall_clock',new THREE.CylinderGeometry(.19,.19,.032,24).rotateX(Math.PI/2),[x,y,z],mat.dark);
  emit('personal','clock_face',new THREE.CircleGeometry(.171,24),[x,y,z+.019],mat.paper);
  block('personal','clock_hand',[x,y+.038,z+.023],[.008,.08,.002],mat.dark);block('personal','clock_hand',[x+.038,y,z+.024],[.08,.008,.002],mat.dark);
 }
 const {desk,chair,cabinet,shelf,bed,sink,table,plant}=furniture;
 if(map.id==='laundrette'){
  for(let i=0;i<4;i++)washer(.48,1.45+i*1.20,-Math.PI/2,{number:i+1});
  const dryers=[[7.70,.70,Math.PI/2],[7.70,3.65,Math.PI/2],[6.50,.48,Math.PI]];
  for(const [i,at]of dryers.entries())for(let stack=0;stack<2;stack++)washer(...at,{dryer:true,stack,number:5+i*2+stack});
  table(4.12,4.45,2.6,.88,.84);folded(3.37,.86,4.45,.40,.33);folded(4.05,.86,4.45,.35,.34,faded);bottle(5.04,.86,4.40);paper(4.65,.86,4.43,.17,.22);
  table(3.9,.38,2,.43,.42);block('furniture','waiting_bench_back',[3.9,.70,.18],[2,.49,.055],mat.wood,{collision:true});
  label('WHITEWASH / SELF SERVICE',[4.6,2.16,.115],0,2.3,.22);label('WASH 40° / DRY LOW',[.126,1.90,3],Math.PI/2,1.55,.15);clock(6.4,1.88,.14);
  for(let i=0;i<3;i++)bottle(3.3+i*.30,.46,.39,i%2?mat.white:mat.blue);
  // Laundry baskets and wheeled cages are parked beside the folding bench.
  for(const [x,z]of [[3.05,5.05],[5.40,5.05]]){
   block('laundry','laundry_cart_base',[x,.14,z],[.54,.10,.48],mat.metal,{collision:true});
   for(const dx of [-.24,.24])for(const dz of [-.21,.21])round('laundry','cart_post',[x+dx,.46,z+dz],.012,.64,mat.metal);
   for(const y of [.29,.44,.59,.74]){block('laundry','cart_wire',[x,y,z-.21],[.49,.012,.012],mat.metal);block('laundry','cart_wire',[x,y,z+.21],[.49,.012,.012],mat.metal);}
   folded(x,.40,z,.41,.34);mark('laundry-cart',[x,0,z]);
  }
  desk(10.1,.62,Math.PI);chair(10.1,1.50,Math.PI);cabinet(11.54,3.1,.65,1.75,Math.PI/2,'files');paper(9.75,.77,.52);mug(10.5,.77,.57);lamp(9.45,.77,.67,'office');
  shelf(11.65,5.02,1.1,Math.PI/2);for(let i=0;i<4;i++)bottle(11.5,.71,4.62+i*.25,i%2?mat.blue:mat.white);
  round('machines','water_heater',[.87,.99,10.03],.43,1.92,mat.white,{collision:true});round('machines','heater_flue',[.87,2.13,10.03],.10,.39,mat.metal);
  for(const z of [8.25,8.64,9.03])block('machines','service_meter',[.18,1.46,z],[.14,.26,.24],mat.metal);for(const x of [.65,1.0,1.35])round('machines','service_pipe',[x,2.22,9.5],.032,.56,mat.metal,{rotation:[Math.PI/2,0,0]});
  shelf(3.47,10.1,1.0,Math.PI/2);bottle(3.30,.71,9.88);bottle(3.30,1.23,10.15);lamp(3.35,1.75,10.1,'boiler');
  table(6.1,10.34,2.65,.65,.78);washer(4.53,8.38,0,{number:11});paper(6.30,.80,10.28,.28,.21);block('tools','open_toolbox',[5.35,.90,10.30],[.42,.20,.27],mat.red);for(let i=0;i<5;i++)block('tools','spanner',[6.60+i*.11,.81,10.30],[.027,.012,.18],mat.metal);lamp(7.08,.80,10.36,'repair');
  sink(8.55,10.35);table(10.4,10.35,1.45,.66,.73);chair(11.5,10.28,-Math.PI/2);mug(10.1,.75,10.3);paper(10.6,.75,10.3);hanging(11.86,1.75,8.2,-Math.PI/2);
  label('STAFF ONLY',[6.7,2.2,5.69],Math.PI,1.02,.12);label('REPAIRS',[6.2,2.19,7.28],Math.PI,.85,.10);mark('folding-counter',[4.12,.84,4.45]);
  emit('machines','extraction_duct',new THREE.CylinderGeometry(.14,.14,6.5,16).rotateZ(Math.PI/2),[4.1,2.33,5.37],mat.metal);
 }else{
  desk(3.9,.92,Math.PI);block('furniture','reception_counter',[3.8,.55,1.48],[2.0,1.10,.20],mat.darkwood,{collision:true});
  paper(3.55,.77,.78,.27,.31);mug(4.2,.77,.90);lamp(4.5,.77,1.0,'reception');chair(.65,2.3,Math.PI/2);chair(.65,3.35,Math.PI/2);plant(4.4,4.0);
  label('HOLLOWAY / NIGHT DESK',[3.8,.83,1.59],0,1.7,.16);clock(1.0,1.85,.14);
  block('personal','room_key_board',[4.85,1.58,1.35],[.055,.80,.70],mat.darkwood);
  for(let i=0;i<8;i++){const z=1.11+(i%4)*.16,y=1.78-Math.floor(i/4)*.35;block('personal','room_key_tag',[4.81,y,z],[.012,.10,.045],mat.paper);emit('personal','room_key_ring',new THREE.TorusGeometry(.015,.003,5,10).rotateY(Math.PI/2),[4.79,y+.063,z],mat.metal);}
  const rooms=[{id:'room01',bed:[8.7,1.65],night:[7.58,1.2],bath:[5.78,.48],case:[9.47,3.7],door:[7.5,4.68],number:'01'},
   {id:'room02',bed:[13.55,1.65],night:[12.44,1.2],bath:[10.65,.48],case:[14.4,3.8],door:[12.3,4.68],number:'02'},
   {id:'room03',bed:[3.55,10.4],night:[2.43,10.85],bath:[.65,11.15],case:[.60,7.3],door:[2.2,6.52],number:'03',south:true},
   {id:'room04',bed:[8.45,10.4],night:[7.33,10.85],bath:[5.50,11.15],case:[5.34,7.3],door:[7.4,6.52],number:'04',south:true}];
  for(const room of rooms){
   const [bx,bz]=room.bed,[nx,nz]=room.night,[sx,sz]=room.bath;bed(bx,bz,false,room.south?0:Math.PI);table(nx,nz,.46,.42,.52);lamp(nx,.54,nz,room.id);mug(nx-.11,.54,nz-.10);
   block('personal','bedside_telephone',[nx+.09,.565,nz+.075],[.18,.05,.13],mat.dark);for(let i=0;i<3;i++)block('personal','telephone_key',[nx+.06+i*.024,.592,nz+.04],[.014,.003,.013],mat.paper);
   suitcase(...room.case,.12);hanging(room.south?bx-.93:bx+.91,1.75,room.south?11.62:.18,room.south?Math.PI:0);paper(nx,.54,nz-.05,.14,.18);
   // Compact open wash recess: real fixtures and a modest privacy screen.
   sink(sx,sz,room.south?0:Math.PI);const tz=room.south?sz-.62:sz+.62;
   round('bathroom','toilet_bowl',[sx+1.0,.35,tz],.22,.35,mat.white,{collision:true});block('bathroom','toilet_cistern',[sx+1,.70,sz],[.40,.50,.20],mat.white,{collision:true});
   block('bathroom','wash_recess_screen',[sx+1.48,1.03,sz],[.07,2.06,1.40],mat.wall,{collision:true});block('bathroom','mirror',[sx,1.55,room.south?11.66:.14],[.58,.65,.025],mat.glass);
   folded(sx,.91,sz,.27,.23);bottle(sx-.25,.91,sz,mat.white);
   const [dx,dz]=room.door;label(room.number,[dx,1.73,dz],room.south?0:Math.PI,.19,.11);
   block('fabric','door_mat',[dx,.009,room.south?dz+.38:dz-.38],[.68,.014,.40],faded);mark('motel-bed',[bx,0,bz]);
  }
  shelf(10.25,7.7,1.55,-Math.PI/2);shelf(14.4,7.7,1.55,Math.PI/2);for(const x of [10.40,14.23])for(const z of [7.20,7.75,8.23]){folded(x,.705,z,.27,.38);folded(x,1.225,z,.28,.39,faded);}
  washer(13.5,8.48,0,{number:1});cabinet(14.37,10.35,.7,1.85,Math.PI/2);table(11.1,11.38,1.50,.55,.76);block('tools','maintenance_box',[10.7,.87,11.37],[.45,.20,.28],mat.blue);bottle(11.45,.78,11.4);lamp(11.65,.78,11.4,'maintenance');
  label('QUIET AFTER 22:00',[8.7,1.75,4.68],Math.PI,1.3,.12);label('LINEN',[12.3,2.15,6.29],Math.PI,.7,.12);label('ROOMS 01–04',[2.2,2.17,4.68],Math.PI,1.2,.13);
 }
 return {counts,anchors};
}
