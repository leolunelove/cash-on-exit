import {arrivalVanPlan,createArrivalVan} from './contract-van.js';
// Arrival spaces stay outside the interior plans. Their coordinates are world
// coordinates, so the front door joins real floor rather than a scene transition.
const ARRIVALS={
 apartment:{bounds:[4.8,8.95,-6.8,0],spawn:[6.85,0,-5.6],yaw:180,doorAt:[6.85,0,0],contactAt:[5.45,0,-1.85],exitAt:[6.85,0,-5.65],siteLabel:'MORROW COURT / FRONT COURTYARD',axis:'z',height:2.62},
 clinic:{bounds:[4.65,8.65,-6.5,0],spawn:[6.6,0,-5.3],yaw:180,doorAt:[6.6,0,0],contactAt:[5.3,0,-1.8],exitAt:[6.6,0,-5.35],siteLabel:'NORTHLINE CLINIC / SERVICE ALLEY',axis:'z',height:2.72},
 laundrette:{bounds:[.15,4.1,-6.8,0],spawn:[2,0,-5.6],yaw:180,doorAt:[2,0,0],contactAt:[.85,0,-1.85],exitAt:[2,0,-5.65],siteLabel:'WHITEWASH / REAR SERVICE COURT',axis:'z',height:2.62},
 motel:{bounds:[.15,4.2,-6.8,0],spawn:[2.1,0,-5.6],yaw:180,doorAt:[2.1,0,0],contactAt:[.85,0,-1.85],exitAt:[2.1,0,-5.65],siteLabel:'HOLLOWAY MOTOR LODGE / GUEST ENTRANCE',axis:'z',height:2.62},
 office:{bounds:[-6.5,0,4.15,7.75],spawn:[-5.3,0,5.95],yaw:-90,doorAt:[0,0,5.95],contactAt:[-1.8,0,4.8],exitAt:[-5.35,0,5.95],siteLabel:'BELL & FINCH / STREET ENTRANCE',axis:'x',height:2.7},
};

export function getContractArrival(mapId){
 const spec=ARRIVALS[mapId];if(!spec)throw new Error('Unknown arrival site: '+mapId);
 const arrival={...structuredClone(spec),doorId:'ENTRY'};arrival.van=arrivalVanPlan(arrival);
 arrival.gearAt=[...arrival.van.gearAt];arrival.gearYaw=arrival.van.gearYaw;arrival.gearStandAt=[...arrival.van.gearStandAt];
 if(arrival.axis==='x')arrival.bounds[0]=arrival.van.bounds[0]-.5;else arrival.bounds[2]=arrival.van.bounds[2]-.5;
 return arrival;
}

/** Fitted exterior shell only. The contract runtime owns the contact,
 * equipment case and interactions. Existing shape/box helpers batch all parts. */
export function createContractArrival({map,box,shape,doors,mat,material,label,addLight}){
 const arrival=getContractArrival(map.id),[x0,x1,z0,z1]=arrival.bounds,h=arrival.height;
 const cx=(x0+x1)/2,cz=(z0+z1)/2,w=x1-x0,d=z1-z0,office=map.id==='office';
 const shell=material('arrival_masonry',map.id==='apartment'?'#8b8980':office?'#87918c':'#81918c','plaster',1,.0008);
 const paving=material('arrival_paving',office?'#545d5a':'#646b63','tile',1,.0005);
 const matte=material('arrival_coated_steel','#48524e','metal',1,.0004);
 const glass=material('arrival_lit_glass','#a6b5b2','plaster',1,.012);
 const bulb=material('arrival_practical','#d7d6bd','plaster',1,.035);
 box('arrival_floor',[cx,-.09,cz],[w,.18,d],paving,{floor:true});
 // Open to the sky. Only the immediate doorway has a shallow rain canopy.
 const facadeHeight=7.8;
 if(office)box('entry_canopy',[-.48,h+.05,arrival.doorAt[2]],[.96,.10,2.0],matte);
 else box('entry_canopy',[arrival.doorAt[0],h+.05,-.48],[2.1,.10,.96],matte);
 const wall=(at,size)=>box('arrival_wall',at,size,shell);
 if(office){wall([x0,.52,cz],[.18,1.04,d]);wall([cx,facadeHeight/2,z0],[w,facadeHeight,.18]);wall([cx,facadeHeight/2,z1],[w,facadeHeight,.18]);wall([.02,(4.85+h)/2,cz],[.19,4.85-h,d]);}
 else{wall([x0,facadeHeight/2,cz],[.18,facadeHeight,d]);wall([x1,facadeHeight/2,cz],[.18,facadeHeight,d]);wall([cx,.52,z0],[w,1.04,.18]);wall([cx,(4.85+h)/2,.02],[w,4.85-h,.19]);}
 // Small flush details never replace substantial collision geometry.
 const detail=(name,at,size,m=matte,options={})=>box('arrival_'+name,at,size,m,{collision:false,...options});
 if(office){
  label('BELL & FINCH',[ -.12,2.37,5.95],-Math.PI/2,1.4,.16);
  label('12 / PRIVATE OFFICES',[-.13,1.52,4.92],-Math.PI/2,.65,.16);
  detail('entry_intercom',[-.13,1.25,6.82],[.06,.24,.16],mat.dark);
  detail('entry_button',[-.168,1.23,6.82],[.008,.025,.045],mat.metal);
  detail('floor_mat',[-.7,.008,5.95],[1.1,.012,1.45],mat.cloth);
  detail('street_curb',[x0+.18,.06,cz],[.3,.12,d-.2],mat.trim);
  label('STREET ACCESS',[x0+.11,.8,5.95],Math.PI/2,.9,.12);
 }else{
  // The street-side gate is shut behind the operator; the building entrance is
  // the only route forward. Its visual panels sit on the rear collision wall.
  const rear=z0+.11,gateX=arrival.doorAt[0];
  detail('gate_top',[gateX,1.08,rear],[w-.2,.04,.05],mat.metal);
  for(let i=0;i<12;i++)detail('gate_rail',[x0+.18+i*(w-.36)/11,1.35,rear],[.018,.55,.018],matte);
  label('STREET ACCESS',[gateX,.8,rear+.04],0,1.0,.12);
  label(map.id==='apartment'?'MORROW COURT / 18':map.id==='motel'?'HOLLOWAY MOTOR LODGE / RECEPTION':map.id==='laundrette'?'WHITEWASH / COLLECTIONS':'NORTHLINE / STAFF ENTRANCE',[arrival.doorAt[0],2.35,-.12],Math.PI,1.55,.15);
  detail('drain',[cx,.009,-.30],[w-.3,.012,.12],mat.dark);
  for(let i=0;i<18;i++)detail('drain_slot',[x0+.25+i*(w-.5)/18,.016,-.30],[.025,.004,.08],mat.metal);
  detail('threshold',[arrival.doorAt[0],.012,0],[1.22,.024,.23],mat.metal);
  if(map.id==='apartment'){
   for(let i=0;i<3;i++){detail('mailbox',[x0+.15,1.28,-1.13-i*.33],[.12,.24,.28],mat.metal);detail('mail_slot',[x0+.215,1.32,-1.13-i*.33],[.012,.015,.19],mat.dark);}
   detail('intercom',[5.98,1.35,-.13],[.15,.25,.06],mat.dark);
   for(let i=0;i<3;i++)detail('intercom_button',[5.98,1.30+i*.055,-.167],[.065,.018,.008],mat.metal);
   detail('water_pipe',[x1-.11,1.25,z0+.4],[.06,2.5,.06],mat.trim);
  }else if(map.id==='clinic'){
   // Rubber dock protection and a marked service edge, with no vehicle in the
   // walking route. This is a small covered staff bay, not an open arena.
   for(const x of [x0+.12,x1-.12])detail('dock_rub_strip',[x,.58,cz],[.05,.18,d-.5],mat.dark);
   for(let i=0;i<4;i++)detail('bay_marking',[x0+.5+i*.18,.012,z0+.65],[.08,.009,.48],mat.paper,{rotation:-.35});
   detail('wash_point',[x0+.14,1.17,-.78],[.11,.26,.17],mat.white);
   label('STAFF ONLY',[5.45,1.5,-.117],Math.PI,.55,.12);
  }else if(map.id==='laundrette'){
   detail('shutter_casing',[cx,2.74,-.14],[w-.3,.19,.22],matte);
   for(let i=0;i<3;i++){detail('return_bin',[x0+.32,.32,-2.8-i*.62],[.43,.64,.49],mat.white);detail('bin_lid',[x0+.32,.65,-2.8-i*.62],[.46,.04,.51],mat.blue);}
   label('COLLECTIONS / 06:00 - 22:00',[cx,2.05,-.13],Math.PI,1.48,.12);
  }else if(map.id==='motel'){
   detail('motel_awning',[cx,2.75,-.68],[w-.24,.08,1.3],mat.cloth);
   detail('night_bell',[x0+.22,1.31,-.12],[.17,.24,.045],mat.metal);
   label('NIGHT RECEPTION',[cx,2.05,-.13],Math.PI,1.25,.12);
   for(let i=0;i<4;i++)detail('motel_room_number',[x1-.104,3.85,z0+2+i*1.7],[.025,.20,.24],mat.paper);
  }
 }
 for(const side of [-1,1]){
  const at=office?[-.10,3.72,cz+side*.83]:[cx+side*.95,3.72,-.10];
  detail('front_window_frame',at,office?[.045,1.12,.67]:[.67,1.12,.045],matte);
  detail('front_window',office?[at[0]-.025,at[1],at[2]]:[at[0],at[1],at[2]-.025],office?[.01,1.0,.56]:[.56,1.0,.01],side===1?glass:mat.dark);
 }
 // Upper residential/business facades frame a visible strip of night sky.
 // These details sit outside the walking lane and do not create a roof.
 for(const y of [3.7,5.9])for(let i=0;i<3;i++){
  if(office){
   const x=x0+1.1+i*(w-2)/2;
   for(const side of [z0,z1]){const z=side===z0?side+.102:side-.102;detail('upper_window_frame',[x,y,z],[.88,1.3,.04],matte);detail('upper_window',[x,y,z+(side===z0?.025:-.025)],[.76,1.18,.012],i===1?glass:mat.dark);detail('window_sill',[x,y-.67,z],[1.0,.07,.15],mat.trim);}
  }else{
   const z=z0+1.15+i*(d-2)/2;
   for(const side of [x0,x1]){const x=side===x0?side+.102:side-.102;detail('upper_window_frame',[x,y,z],[.04,1.3,.88],matte);detail('upper_window',[x+(side===x0?.025:-.025),y,z],[.012,1.18,.76],i===1?glass:mat.dark);detail('window_sill',[x,y-.67,z],[.15,.07,1.0],mat.trim);}
  }
 }
 if(office){
  detail('street_asphalt',[x0-2,-.08,cz],[4,.12,d+12],paving);
  for(const z of [z0+.25,z1-.25])detail('bollard',[x0-.7,.44,z],[.14,.88,.14],matte);
  detail('road_line',[x0-3,.001,cz],[.08,.006,2.5],mat.paper);
  detail('rain_pipe',[cx,3.7,z1-.14],[.08,7.4,.08],matte);
 }else{
  detail('street_asphalt',[cx,-.08,z0-2],[w+12,.12,4],paving);
  for(const x of [x0+.3,x1-.3])detail('bollard',[x,.44,z0-.65],[.14,.88,.14],matte);
  detail('road_line',[cx,.001,z0-3],[2.5,.006,.08],mat.paper);
  detail('rain_pipe',[x1-.14,3.7,z0+1],[.08,7.4,.08],matte);
 }
 const puddle=material('arrival_puddle','#65727a','metal',1,.0002);
 detail('wet_patch',office?[-3.6,.006,5.25]:[cx-.4,.006,z0+2.4],office?[1.3,.004,.6]:[.6,.004,1.3],puddle);
 // Equipment is prepared inside the van; the outside approach is clear.
 const zone=[...arrival.bounds],fixtures=office?[[-.38,2.57,5.95],[-3.7,2.55,z1-.16]]:[[x0+.16,h-.15,z0+2.1],[arrival.doorAt[0],h-.15,-.38]];
 for(const [i,at]of fixtures.entries()){
  detail('practical_base',at,[office?.7:.52,.06,.16],matte);
  detail('practical_diffuser',[at[0],at[1]-.036,at[2]],[office?.63:.45,.016,.12],bulb);
  addLight({at:[at[0],at[1]-.06,at[2]],color:map.id==='apartment'?[.041,.035,.026]:[.033,.042,.044],zone,radius:3.3,kind:'arrival'});
 }
 // One plain wall briefing holder identifies the waiting point without
 // duplicating the interactive contact or planting a prop in their feet.
 const contact=arrival.contactAt;
 if(office){detail('notice_holder',[contact[0],1.62,z0+.11],[.48,.6,.025],matte);label('SITE CONTACT',[contact[0],1.65,z0+.13],0,.42,.11);}
 else{detail('notice_holder',[x0+.12,1.55,contact[2]],[.025,.55,.42],matte);label('SITE CONTACT',[x0+.14,1.57,contact[2]],Math.PI/2,.37,.11);}
 createArrivalVan({arrival,box,shape,doors,mat,material,label,addLight});
 return {...arrival,outdoors:true,openSky:true,benchTop:arrival.van.benchTop,fixtureCount:fixtures.length+2};
}
