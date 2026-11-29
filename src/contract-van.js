import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

/** A compact service van built into the approach, with real cargo-door leaves.
 * Local +Z faces the building; the cab points back toward the street. */
export function arrivalVanPlan(arrival){
 const alongX=arrival.axis==='x',rear=alongX?[arrival.spawn[0]-.8,0,arrival.spawn[2]]:[arrival.spawn[0],0,arrival.spawn[2]-.8];
 const at=(x,y,z)=>alongX?[rear[0]+z,y,rear[2]-x]:[rear[0]+x,y,rear[2]+z];
 const spawn=at(-.08,.14,-1.40),gearAt=at(.73,1.00,-1.05);
 const spawnYaw=THREE.MathUtils.radToDeg(Math.atan2(spawn[0]-gearAt[0],spawn[2]-gearAt[2]));
 return {rear,spawn,outside:at(0,0,.95),handle:at(-.12,1.12,-.055),yaw:arrival.yaw,exitYaw:arrival.yaw,spawnYaw,spawnPitch:-30,gearAt,gearYaw:alongX?Math.PI/2:0,gearStandAt:[...spawn],benchTop:1.0,doorId:'VAN',axis:arrival.axis,bounds:alongX?[rear[0]-4.7,rear[0]+.18,rear[2]-1.17,rear[2]+1.17]:[rear[0]-1.17,rear[0]+1.17,rear[2]-4.7,rear[2]+.18]};
}

export function createArrivalVan({arrival,box,shape,mat,material,label,addLight,doors}){
 const plan=arrival.van,alongX=plan.axis==='x',rear=plan.rear,rotation=alongX?Math.PI/2:0;
 const at=(x,y,z)=>alongX?[rear[0]+z,y,rear[2]-x]:[rear[0]+x,y,rear[2]+z];
 const sized=([x,y,z])=>alongX?[z,y,x]:[x,y,z];
 const paint=material('van_painted_steel','#68716d','metal',1,.00065),lining=material('van_cargo_lining','#858278','wood',1,.0007),rubber=material('van_rubber','#242b29','metal',1,.00035),floor=material('van_cargo_floor','#484d47','carpet',2,.0006),glass=material('van_glass','#253239','metal',1,.0004);
 for(const m of [paint,lining,glass])if(m.uniforms){m.uniforms.uPhotoMix.value*=.35;m.uniforms.uRoughness.value=m===glass?.20:m===paint?.37:.8;}
 const part=(name,p,s,m=paint,opt={})=>box('van_'+name,at(...p),sized(s),m,opt);
 const detail=(name,p,s,m=paint,opt={})=>part(name,p,s,m,{collision:false,...opt});
 part('deck',[0,.07,-1.32],[2.18,.14,2.68],floor,{floor:true});
 part('rear_step',[0,.035,.17],[1.9,.07,.35],rubber,{floor:true});
 part('roof',[0,2.30,-2.18],[2.26,.12,4.35]);
 for(const side of [-1,1]){
  part('side_panel',[side*1.11,1.20,-1.32],[.10,2.2,2.68]);
  detail('inside_ply',[side*1.05,1.18,-1.34],[.016,1.83,2.46],lining);
  for(const z of [-.45,-1.32,-2.2])detail('cargo_rib',[side*1.01,1.24,z],[.055,2.02,.055],mat.metal);
  detail('sill',[side*.99,.22,-1.31],[.10,.12,2.6],rubber);
  detail('side_trim',[side*1.168,.65,-2.16],[.018,.13,4.1],rubber);
  part('cab_side',[side*1.1,.60,-3.57],[.10,1.2,1.8]);
  detail('cab_window',[side*1.12,1.57,-3.5],[.025,.66,1.44],glass);
  detail('door_seam',[side*1.165,1.16,-2.76],[.01,1.9,.012],rubber);
  detail('cab_handle',[side*1.18,1.08,-2.98],[.035,.04,.18],rubber);
  detail('mirror_arm',[side*1.25,1.54,-4.06],[.24,.035,.04],rubber);
  detail('mirror',[side*1.36,1.6,-4.10],[.12,.23,.15],rubber);
  for(const z of [-.83,-3.78]){
   const wheel=new THREE.CylinderGeometry(.36,.36,.20,24);wheel.rotateZ(Math.PI/2);wheel.rotateY(rotation);shape('van_tyre',wheel,at(side*1.09,.36,z),rubber,{collision:false});
   const hub=new THREE.CylinderGeometry(.19,.19,.212,20);hub.rotateZ(Math.PI/2);hub.rotateY(rotation);shape('van_wheel',hub,at(side*1.09,.36,z),mat.metal,{collision:false});
  }
  detail('tail_lamp',[side*.99,1.11,.065],[.10,.45,.035],mat.red);
  detail('cargo_tie_rail',[side*.985,.60,-1.5],[.035,.07,1.8],mat.metal);
  for(const z of [-.65,-1.35,-2.05])detail('tie_down',[side*.96,.61,z],[.03,.12,.06],rubber);
 }
 part('bulkhead',[0,1.19,-2.66],[2.12,2.12,.10],lining);
 detail('bulkhead_grille',[0,1.72,-2.598],[.78,.32,.025],rubber);
 for(let i=0;i<9;i++)detail('grille_bar',[-.35+i*.0875,1.72,-2.58],[.019,.29,.016],mat.metal);
 part('front_panel',[0,.71,-4.46],[2.18,1.36,.10]);
 detail('windscreen',[0,1.68,-4.49],[1.95,.70,.025],glass);
 detail('front_bumper',[0,.29,-4.55],[2.28,.20,.18],rubber);
 detail('rear_bumper',[0,.18,.07],[2.25,.14,.17],rubber);
 for(const side of [-1,1])detail('headlight',[side*.77,.85,-4.52],[.39,.20,.035],mat.white);
 // The issued case lives on a fixed side cabinet. Its footprint leaves a
 // continuous centre aisle; the interaction point is within arm's reach at spawn.
 part('prep_bench_cabinet',[.73,.52,-1.10],[.60,.74,1.60],paint);
 part('prep_bench_top',[.73,.96,-1.10],[.62,.08,1.64],rubber);
 detail('bench_edge',[.410,.963,-1.10],[.018,.066,1.62],mat.metal);
 for(const z of [-1.49,-.72]){
  detail('bench_drawer',[.420,.56,z],[.018,.51,.72],lining);
  detail('drawer_pull',[.402,.68,z],[.025,.028,.21],rubber);
  detail('drawer_seam',[.407,.29,z],[.012,.012,.68],mat.metal);
 }
 // Cargo restraint hardware and an actually coiled strap, secured against the
 // bulkhead rather than scattered on the walking floor.
 for(const x of [-.70,-.47]){
  const ring=new THREE.TorusGeometry(.040,.007,6,16);ring.rotateY(rotation);
  shape('van_restraint_ring',ring,at(x,1.04,-2.57),mat.metal,{collision:false});
 }
 for(let i=0;i<4;i++){
  const coil=new THREE.TorusGeometry(.065+i*.008,.0045,5,18);coil.rotateY(rotation);
  shape('van_tie_strap_coil',coil,at(-.57,.87,-2.548+i*.007),mat.cloth,{collision:false});
 }
 detail('ratchet',[-.57,.77,-2.52],[.075,.13,.025],mat.metal);
 detail('ratchet_handle',[-.57,.78,-2.50],[.045,.075,.018],rubber);
 // A narrow shelf holds a radio and the operator's spare work gloves.
 detail('utility_shelf',[-.85,1.02,-1.85],[.32,.035,.65],mat.metal);
 detail('radio_base',[-.88,1.071,-2.04],[.16,.067,.18],rubber);
 detail('radio',[-.88,1.22,-2.04],[.13,.25,.10],rubber);
 detail('radio_grille',[-.88,1.20,-1.984],[.098,.11,.009],mat.metal);
 for(let i=0;i<4;i++)detail('radio_grille_slot',[-.88,1.165+i*.027,-1.977],[.086,.010,.006],rubber);
 detail('radio_display',[-.88,1.306,-1.982],[.082,.029,.006],mat.screen);
 detail('radio_antenna',[-.916,1.48,-2.04],[.009,.28,.009],rubber);
 for(const x of [-.94,-.79]){
  detail('spare_glove_palm',[x,1.065,-1.66],[.098,.038,.13],mat.cloth);
  for(let i=0;i<4;i++)detail('spare_glove_finger',[x-.033+i*.022,1.060,-1.55],[.019,.029,.10-(i===0?.018:0)],rubber);
  detail('spare_glove_cuff',[x,1.065,-1.75],[.104,.033,.055],rubber);
 }
 // The job sheet is clipped to a board at eye level, with printed linework.
 detail('job_clipboard',[1.031,1.51,-2.19],[.022,.40,.27],rubber);
 detail('job_sheet',[1.015,1.51,-2.19],[.008,.35,.23],mat.paper);
 detail('job_clip',[1.002,1.685,-2.19],[.019,.035,.12],mat.metal);
 label('4417 / JOB SHEET',at(.999,1.61,-2.19),rotation-Math.PI/2,.20,.032);
 for(let i=0;i<5;i++)detail('job_line',[1.008,1.54-i*.037,-2.19],[.006,.003,i===4?.11:.18],mat.dark);
 for(const z of [-2.32,-2.08]){
  detail('boxed_supplies',[.78,.235,z],[.34,.19,.22],mat.cloth);
  detail('box_lid',[.78,.337,z],[.35,.015,.23],rubber);
  detail('box_tape',[.78,.348,z],[.07,.009,.23],mat.paper);
 }
 // Fitted task strip casts the same room-scoped practical light as the van's
 // roof lamp. The open lid rises in front of it, without intersecting the strip.
 detail('prep_task_base',[1.015,1.94,-1.18],[.045,.062,.95],rubber);
 detail('prep_task_diffuser',[.987,1.925,-1.18],[.014,.026,.88],mat.lamp);
 addLight({at:at(.85,1.90,-1.18),color:[.023,.027,.025],zone:[...plan.bounds],radius:1.65,kind:'van-preparation'});
 // Restrained work clutter fixed to the bulkhead, clear of the exit lane.
 detail('first_aid',[.72,1.22,-2.56],[.34,.33,.10],mat.white);
 detail('aid_cross_a',[.72,1.22,-2.50],[.18,.04,.012],mat.red);
 detail('aid_cross_b',[.72,1.22,-2.50],[.04,.18,.012],mat.red);
 detail('utility_box',[-.72,.39,-2.39],[.50,.48,.40],rubber);
 detail('box_strap',[-.72,.4,-2.175],[.055,.44,.025],mat.cloth);
 for(const x of [-.62,.62])detail('ceiling_rail',[x,2.22,-1.34],[.04,.035,2.50],mat.metal);
 label('4417 / PRIVATE HIRE',at(0,1.0,-2.595),rotation,1.0,.17);
 label('SERVICE VEHICLE',at(0,.58,.102),rotation,.9,.12);
 // Each leaf's geometry is authored in world coordinates for createDoors.
 const parts=[];
 for(const side of [-1,1]){
  const name='door_VAN_'+(side<0?'left':'right'),hinge=at(side*1.065,0,0),open=side<0?-104:104;
  const leafGeo=new THREE.BoxGeometry(1.055,2.13,.075);leafGeo.rotateY(rotation);leafGeo.translate(...at(side*.53,1.205,0));shape(name,leafGeo,[0,0,0],paint,{dynamic:true});parts.push({name,hinge,open});
  // Pressed inner panels, gasket and reinforcing ribs identify a cargo door
  // even before it opens, instead of reading as a flat wall.
  const trimName=name+'_lining_iron',trimGeo=new THREE.BoxGeometry(.84,.69,.026);trimGeo.rotateY(rotation);trimGeo.translate(...at(side*.53,1.72,-.051));shape(trimName,trimGeo,[0,0,0],lining,{dynamic:true});parts.push({name:trimName,hinge,open});
  const lowName=name+'_lower_iron',lowGeo=new THREE.BoxGeometry(.84,.63,.03);lowGeo.rotateY(rotation);lowGeo.translate(...at(side*.53,.53,-.052));shape(lowName,lowGeo,[0,0,0],rubber,{dynamic:true});parts.push({name:lowName,hinge,open});
  const panels=[];
  const component=(size,p)=>{const g=new THREE.BoxGeometry(...size);g.rotateY(rotation);g.translate(...at(...p));panels.push(g);};
  component([.028,1.97,.025],[side*.28,1.20,-.068]);
  component([.05,.19,.016],[side*.12,1.10,-.052]);component([.18,.025,.05],[side*.16,1.12,-.07]);
  // One continuous inner lever and latch plate; exterior lever is the same fit.
  component([.05,.19,.016],[side*.12,1.10,.052]);component([.18,.025,.05],[side*.16,1.12,.07]);
  const iron=name+'_iron',hardware=mergeGeometries(panels);panels.forEach(g=>g.dispose());shape(iron,hardware,[0,0,0],mat.metal,{dynamic:true});parts.push({name:iron,hinge,open});
 }
 const p0=at(-1.07,0,-.08),p1=at(1.07,0,.08);
 doors.push({id:'VAN',kind:'swing',steel:true,cost:0,at:[rear[0],rear[2]],rect:[Math.min(p0[0],p1[0]),Math.max(p0[0],p1[0]),Math.min(p0[2],p1[2]),Math.max(p0[2],p1[2])],tall:2.3,parts,bars:[]});
 const light=at(0,2.20,-1.22);detail('cargo_lamp',[0,2.225,-1.22],[.42,.025,.17],mat.lamp);
 addLight({at:light,color:[.025,.029,.026],zone:[...plan.bounds],radius:2.0,kind:'van'});
 return plan;
}
