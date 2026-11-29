import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {loadContractWorld} from './contract-world.js';

export const CLASSIC_MAP=Object.freeze({id:'blackout',name:'Blackout House',description:'A ruined three-room concrete shelter. Hold the dark hall, open the workshop, then reconnect the generator wing.',inspiration:'Original compact bunker inspired by boarded-window survival maps.'});
export const CLASSIC_PLAN={
 size:[14,13],height:2.55,warm:false,start:[1.9,0,1.7],yaw:180,
 rooms:[['hold',[0,8,0,13],'MAIN HOLD','tile'],['workshop',[8,14,0,6.5],'WORKSHOP','tile'],['generator',[8,14,6.5,13],'GENERATOR','tile']],
 partitions:[['x',8,0,13,[3.25,10.2]],['z',6.5,8,14,[11]]],
 spots:{entry:[1.9,1.7],hold:[2,10.2],workshop:[10.6,3.3],generator:[10.9,10.2]},
 labels:{entry:'START',hold:'MAIN HOLD',workshop:'WORKSHOP',generator:'GENERATOR'},power:[13.55,1.25,7.55],
 corridors:[[0,14,0,13]],corridorLights:[[2.1,2.47,2.1],[5.8,2.47,10.7]],
 ambient:[.00065,.00085,.00115],lightLevels:{hold:.17,workshop:.26,generator:.12},ceilingColor:[.014,.018,.022],
};

function furnishBunker({plan,shape,box,mat,material,label,addLight,doors}){
 const [W,D]=plan.size,H=plan.height,anchors=[],windows=[];let count=0;
 const concrete=material('bunker_broken_concrete','#696b61','plaster',1.15),lower=material('bunker_damp_concrete','#424c49','plaster',1.2),rust=material('bunker_rusted_steel','#4d4940','metal',1),wood=material('bunker_board_wood','#6d5b43','wood',1.35),bag=material('bunker_sandbag','#68634d','carpet',1.4),fog=material('bunker_exterior_mist','#586a75','plaster',1,.0016),dead=material('bunker_black_void','#1d282b','plaster',1,.0001);
 concrete.uniforms.uPhotoMix.value=.72;concrete.uniforms.uNormal.value=.4;lower.uniforms.uPhotoMix.value=.65;wood.uniforms.uNormal.value=.45;rust.uniforms.uRoughness.value=.73;
 mat.tile.uniforms.uTint.value.setFromColor(new THREE.Color('#64665e'));mat.tile.uniforms.uPhotoMix.value=.62;mat.tile.uniforms.uRoughness.value=.88;mat.ceiling.uniforms.uTint.value.setFromColor(new THREE.Color('#77776b'));mat.trim.uniforms.uTint.value.setFromColor(new THREE.Color('#4a5049'));mat.door.uniforms.uTint.value.setFromColor(new THREE.Color('#4e564e'));
 const block=(name,at,size,m=concrete,options={})=>{count++;return box('bunker_'+name,at,size,m,options);};
 const detail=(name,at,size,m=concrete,options={})=>block(name,at,size,m,{collision:false,...options});
 const round=(name,at,r,len,m,axis='y',options={})=>{const g=new THREE.CylinderGeometry(r,r,len,16);if(axis==='x')g.rotateZ(Math.PI/2);if(axis==='z')g.rotateX(Math.PI/2);count++;return shape('bunker_'+name,g,at,m,options);};
 function windowWall(axis,fixed,length,openings,inward){
  const orient=axis==='x'?Math.PI/2:0,at=(along,y,normal=0)=>axis==='x'?[fixed+normal,y,along]:[along,y,fixed+normal],sz=(along,y,normal)=>axis==='x'?[normal,y,along]:[along,y,normal];
  let edge=0;
  for(const center of openings){
   const half=.77,left=center-half,right=center+half;
   if(left>edge)block('outer_wall',at((edge+left)/2,H/2),sz(left-edge,H,.26));
   block('window_sill_wall',at(center,.42),sz(1.54,.84,.26));block('window_lintel',at(center,(2.08+H)/2),sz(1.54,H-2.08,.26));
   detail('window_sill',at(center,.85,inward*.035),sz(1.72,.10,.38),lower);
   for(const offset of [-.79,.79])detail('window_reveal',at(center+offset,1.48,inward*.025),sz(.10,1.29,.32),lower);
   detail('window_top',at(center,2.08,inward*.025),sz(1.72,.09,.32),lower);
   // Exterior pockets make the approach legible through missing planks. Their
   // floor is level with the bunker, but the waist-high sill stays solid: only
   // the barrier controller's scripted vault takes a creature across it.
   const id='W'+(windows.length+1),normal=axis==='x'?[inward,0,0]:[0,0,inward],boards=[];
   detail('mist_outside_'+id,at(center,1.31,-inward*2.85),sz(2.45,2.62,.045),fog);
   block('window_apron_'+id,at(center,-.09,-inward*1.41),sz(2.40,.18,2.68),lower,{floor:true});
   for(const side of [-1,1]){
    detail('window_return_'+id,at(center+side*1.23,1.19,-inward*1.41),sz(.14,2.38,2.68),concrete);
    detail('window_return_damp_'+id,at(center+side*1.15,.36,-inward*1.41),sz(.025,.72,2.62),lower);
   }
   for(let row=0;row<3;row++){
    const name='bunker_board_'+id+'_'+(row+1),p=at(center+(row===1?.05:0),1.04+row*.36,inward*.18),rotation=[0,orient,row===1?-.13:.065];
    const board=shape(name,new THREE.BoxGeometry(1.72,.14,.065),p,wood,{dynamic:true,collision:true,rotation});count++;
    // Nail heads share a single child mesh, so they remain attached through
    // tearing, falling and rebuilding without extra loose world transforms.
    const nailParts=[];
    for(const x of [-.60,.60]){const g=new THREE.CylinderGeometry(.013,.013,.012,8);g.rotateX(Math.PI/2);g.translate(x,0,.038);nailParts.push(g.toNonIndexed());g.dispose();}
    const nailsGeo=mergeGeometries(nailParts);nailParts.forEach(g=>g.dispose());
    const nails=shape(name+'_nails',nailsGeo,p,rust,{dynamic:true,collision:false,rotation});board.updateMatrixWorld(true);nails.updateMatrixWorld(true);board.attach(nails);count++;
    boards.push({name,at:[...p],rotation:[...rotation]});
   }
   const p=at(center,1.48),outside=at(center,0,-inward*.70),approach=at(center,0,-inward*1.75),inside=at(center,0,inward*1.05);
   windows.push({id,at:p,axis,normal,outside,approach,inside,boards,width:1.54,height:1.24});anchors.push({kind:'boarded-window',at:p});
   addLight({at:at(center,1.63,inward*.30),color:[.008,.013,.020],radius:3.2,zone:[0,W,0,D],kind:'bunker-window'});
   const zone=axis==='x'?[Math.min(fixed-inward*2.8,fixed+inward*1.5),Math.max(fixed-inward*2.8,fixed+inward*1.5),center-1.3,center+1.3]:[center-1.3,center+1.3,Math.min(fixed-inward*2.8,fixed+inward*1.5),Math.max(fixed-inward*2.8,fixed+inward*1.5)];
   addLight({at:at(center,2.23,-inward*1.2),color:[.010,.016,.024],radius:3.2,zone,kind:'bunker-exterior'});
   edge=right;
  }
  if(edge<length)block('outer_wall',at((edge+length)/2,H/2),sz(length-edge,H,.26));
 }
 windowWall('x',0,D,[2.4,7.7],1);windowWall('x',W,D,[2.3,9.9],-1);windowWall('z',0,W,[2.3,10.9],1);windowWall('z',D,W,[5.5,11.1],-1);
 // A full-height T baffle makes two tight lanes inside the starting room and
 // breaks sightlines without turning the first wave into a tiny dead end.
 block('central_baffle',[3.7,H/2,6.15],[.28,H,6.5]);block('baffle_return',[5.22,H/2,6.6],[2.76,H,.28]);
 for(const z of [2.95,9.35])detail('broken_baffle_edge',[3.7,1.31,z],[.34,2.41,.10],lower);
 for(const x of [3.45,3.95])detail('baffle_damp',[x,.28,6.15],[.015,.56,5.9],lower);
 // Structural beams and exposed conduit stay overhead, leaving the floor flat.
 for(const z of [3.0,8.9])block('ceiling_beam',[7,2.39,z],[13.75,.22,.22],lower);
 for(const x of [1.1,6.7,12.9])round('ceiling_pipe',[x,2.29,6.5],.038,12.4,rust,'z',{collision:false});
 for(const z of [2.1,6.3,10.8])detail('pipe_bracket',[6.7,2.30,z],[.13,.14,.06],rust);
 function sandbags(x,z,alongX=true,rows=2){
  for(let row=0;row<rows;row++)for(let i=0;i<3;i++){
   const along=(i-1)*.49+(row%2?.08:0),at=alongX?[x+along,.14+row*.24,z]:[x,.14+row*.24,z+along];
   const geo=new RoundedBoxGeometry(alongX?.53:.35,.27,alongX?.35:.53,1,.075);count++;shape('bunker_sandbag',geo,at,bag);
   detail('sandbag_seam',[at[0],at[1]+.129,at[2]],[alongX?.42:.018,.008,alongX?.018:.42],wood);
  }
  anchors.push({kind:'sandbags',at:[x,.3,z]});
 }
 sandbags(.39,6.2,false);sandbags(5.8,.40,true);sandbags(13.55,.85,false);sandbags(10.2,12.55,true);
 // Rubble remains at edges, with isolated broad fragments as physical cover;
 // fine chips are decoration and cannot invisibly snag a foot.
 for(const [cx,cz]of [[.45,9.1],[6.7,12.5],[13.45,5.5],[9.1,.38]]){
  for(let i=0;i<9;i++){const x=cx+Math.sin(i*2.41)*.38,z=cz+Math.cos(i*1.91)*.31,large=i<2;block('plaster_rubble',[x,large?.11:.035,z],[large?.39:.14,large?.22:.07,large?.26:.10],i%2?concrete:lower,{collision:large,rotation:i*.7});}
 }
 // A destroyed stair alcove is visual only. A solid low barricade seals its
 // entire width, so no walkable upper safe spot exists for the player.
 block('stair_alcove_side',[1.48,1.10,11.8],[.16,2.2,2.3],lower);block('stair_blockade',[.76,.50,10.68],[1.38,1.0,.20],concrete);
 for(let i=0;i<5;i++)detail('blocked_stair',[.72,.08+i*.14,10.9+i*.35],[1.21,.15,.38],lower);
 for(let i=0;i<3;i++)detail('stair_barricade',[.77,1.0+i*.28,10.65],[1.44,.18,.07],wood,{rotation:[0,0,i%2?.11:-.08]});
 label('STAIRS / COLLAPSED',[.77,1.58,10.59],Math.PI,1.05,.15);anchors.push({kind:'sealed-stair-alcove',at:[.75,1,11.8]});
 // A period-neutral workroom: heavy bench, tool rack and battered storage.
 block('workbench_top',[12.9,.70,4.25],[1.25,.12,2.0],wood);for(const x of [12.43,13.37])for(const z of [3.45,5.05])block('bench_leg',[x,.32,z],[.10,.64,.10],rust);
 detail('toolboard',[13.83,1.38,4.25],[.035,.92,1.9],lower);
 for(let i=0;i<6;i++){detail('tool_handle',[13.79,1.35,3.57+i*.27],[.055,.31,.035],wood);detail('tool_head',[13.76,1.51,3.57+i*.27],[.065,.065,.13],rust);}
 block('storage_crate',[9.0,.37,.68],[1.2,.74,.8],wood);for(const z of [.38,.98])detail('crate_binding',[9,.38,z],[1.22,.77,.035],rust);
 // Generator silhouette is fitted along the far wall, away from every door.
 block('generator_base',[12.72,.16,11.7],[1.68,.32,1.26],lower);block('generator_housing',[12.69,.78,11.7],[1.46,1.02,1.02],rust);
 for(let i=0;i<9;i++)detail('generator_vent',[11.95,.80,11.34+i*.09],[.018,.64,.035],dead);
 round('generator_exhaust',[13.17,1.60,12.05],.067,.72,rust);round('exhaust_elbow',[13.17,1.96,12.32],.067,.54,rust,'z');
 label('BLACKOUT HOUSE',[2.25,2.07,.145],0,2.2,.23);label('WORKSHOP / 500',[7.79,2.28,3.25],-Math.PI/2,1.12,.15);label('GENERATOR / 750',[7.79,2.28,10.2],-Math.PI/2,1.3,.15);
 label('POWER ROOM / 750',[11,2.29,6.29],Math.PI,1.35,.15);
 const prices=[500,750,750];doors.forEach((door,i)=>{door.cost=prices[i];door.steel=true;});
 const ammo=[];
 const ammoMaterial=material('bunker_ammo_tin','#72775a','metal',1.2);
 for(const [index,at]of [[12.45,.61,1.2],[12.9,.61,8.9]].entries()){
  block('ammo_stand',[at[0],.245,at[2]],[.73,.49,.58],wood);
  const g=new RoundedBoxGeometry(.44,.23,.27,1,.018);g.translate(...at);shape(index?'classic_ammo_second':'scan_ammo',g,[0,0,0],ammoMaterial,{dynamic:true});
  detail('ammo_lid',[at[0],at[1]+.126,at[2]],[.46,.022,.29],rust);label('AMMO / 250',[at[0],.37,at[2]-.30],Math.PI,.62,.12);ammo.push({at});anchors.push({kind:'ammo-station',at});
 }
 const crates=[];
 for(const [id,at]of [['mag',[10.05,.42,5.65]],['reload',[9.05,.42,11.9]],['rounds',[4.35,.42,11.85]]]){
  block('upgrade_base',at,[.83,.64,.61],wood);const lid='classic_crate_'+id+'_lid',latch='classic_crate_'+id+'_latch';
  const lg=new THREE.BoxGeometry(.86,.075,.64);lg.translate(at[0],at[1]+.36,at[2]);shape(lid,lg,[0,0,0],wood,{dynamic:true});
  const cg=new THREE.BoxGeometry(.16,.13,.025);cg.translate(at[0],at[1]+.23,at[2]-.322);shape(latch,cg,[0,0,0],rust,{dynamic:true});
  label(id==='mag'?'LONG MAGAZINE':id==='reload'?'FAST RELOAD':'HEAVY ROUNDS',[at[0],at[1]+.04,at[2]-.315],Math.PI,.70,.11);
  crates.push({id,at:[...at],lid,latch,hinge:[at[0],at[1]+.36,at[2]+.32],catch:[at[0],at[1]+.285,at[2]-.322],axis:[1,0,0]});anchors.push({kind:'upgrade-crate',at:[...at]});
 }
 const powerAt=[13.55,1.25,7.55];
 block('power_panel',[13.82,1.25,7.55],[.15,.53,.40],rust);const pin=[13.72,1.42,7.55],lever='classic_power_lever',g=new THREE.BoxGeometry(.065,.25,.085);g.translate(13.64,1.30,7.55);shape(lever,g,[0,0,0],mat.red,{dynamic:true});
 label('RESTORE POWER',[13.72,1.88,7.55],-Math.PI/2,1.0,.13);anchors.push({kind:'power-switch',at:powerAt});
 addLight({at:[11.0,2.25,10.3],color:[.007,.010,.008],radius:3.6,zone:'generator',kind:'bunker-emergency'});
 addLight({at:[10.8,2.25,3.3],color:[.011,.008,.005],radius:3.4,zone:'workshop',kind:'bunker-worklight'});
 return {counts:{meshes:count,lights:18,categories:{ruin:1,barricades:windows.length,storage:3}},anchors,meta:{ammo,crates,power:{at:powerAt,lever,pin,axis:[0,0,1]},windows,serviceLights:[{at:[11,2.25,10.3],color:[.006,.008,.006]},{at:[10.8,2.25,3.3],color:[.005,.006,.006]}]}};
}

export async function loadClassicWorld(renderer,onProgress=()=>{}){
 const world=await loadContractWorld(renderer,null,onProgress,{map:CLASSIC_MAP,plan:CLASSIC_PLAN,build:furnishBunker,meta:{classic:true,classicMap:{...CLASSIC_MAP},arrival:null,exposure:{max:44,key:.18,protect:1.8,noise:.026,black:.024}}});
 delete world.meta.contractMap;delete world.meta.contractSpots;delete world.meta.contractSpawnSpots;delete world.meta.contractRooms;
 return world;
}
