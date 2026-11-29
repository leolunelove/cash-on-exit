import * as THREE from 'three';

const MAX_LIGHTS=28;
const within=(b,x,z,margin=0)=>x>=b[0]-margin&&x<=b[1]+margin&&z>=b[2]-margin&&z<=b[3]+margin;
const ROOM_LEVELS={
 apartment:{living:.20,bedroom:.10,utility:.55,kitchen:.95,bath:.72,spare:.22,study:.27},
 clinic:{waiting:.74,exam1:.63,exam2:.24,dispensary:.48,treatment:.68,laboratory:.72,service:.24},
 office:{reception:.70,meeting:.42,records:.28,workroom:.35,director:.18,service:.55},
};

/** Static, room-local practical lights and a shared CPU-readable diffuse bake.
 * The floor shadow field uses the actual furniture bounds, so lights behind
 * a sofa or desk cannot turn its footprint into a flat glowing rectangle.
 */
export function createInteriorLighting(map,plan,height){
 const [width,depth]=plan.size,lights=[],warm=plan.warm??map.id==='apartment',ambient=plan.ambient??(warm?[.0014,.0017,.0022]:[.0015,.0019,.0024]);
 const rooms=plan.rooms.map(([id,b])=>({id,b}));
 const corridors=plan.corridors??(map.id==='apartment'?[[6.08,7.62,0,depth]]:map.id==='clinic'?[[5.78,7.42,0,9],[0,width,7.38,8.92]]:[[0,width,5.18,6.72]]);
 const zoneAt=(x,z)=>rooms.find(r=>within(r.b,x,z))?.b??corridors.find(b=>within(b,x,z))??[0,width,0,depth];
 function addLight({at,color,radius=4,zone,kind='task',off=false}){
  const bounds=Array.isArray(zone)?zone:typeof zone==='string'?rooms.find(r=>r.id===zone)?.b:null;
  const lamp={at:[...at],color:[...color],radius,zone:bounds??zoneAt(at[0],at[2]),kind,off};
  if(lights.length<MAX_LIGHTS)lights.push(lamp);return lamp;
 }
 for(const [i,at]of plan.corridorLights.entries()){
  const tired=i===2&&map.id!=='clinic',base=warm?[.021,.018,.013]:[.019,.024,.027];
  addLight({at,color:base.map(c=>c*(tired?.28:1)),radius:4.2,kind:'ceiling',off:tired});
 }
 for(const [id,b]of plan.rooms){
  const level=plan.lightLevels?.[id]??ROOM_LEVELS[map.id]?.[id]??.6,base=plan.ceilingColor??(warm?[.032,.025,.016]:map.id==='clinic'?[.025,.033,.035]:[.028,.031,.029]);
  addLight({at:[(b[0]+b[1])/2,height-.08,(b[2]+b[3])/2],color:base.map(c=>c*level),zone:b,radius:4.5,kind:'ceiling',off:level<.25});
 }
 function bake({size=128,occluders=[],footprints=[]}={}){
  const bounce=new Uint16Array(size*size*4),shadow=new Uint8Array(size*size*4);
  // These bounds exclude floors, ceiling fittings and tiny decoration. They
  // are only used for the static floor bake; the flashlight retains real mesh shadows.
  const blocks=occluders.filter(b=>b[3]>.18&&b[2]<height-.2&&Math.max(b[1]-b[0],b[5]-b[4])>.13);
  function blocked(x,z,lamp,offset){
   const start=[x,.035,z],end=[lamp.at[0]+offset,lamp.at[1]-.04,lamp.at[2]-offset*.6];
   const delta=end.map((v,i)=>v-start[i]);
   for(const b of blocks){
    if((start[0]<b[0]&&end[0]<b[0])||(start[0]>b[1]&&end[0]>b[1])||(start[2]<b[4]&&end[2]<b[4])||(start[2]>b[5]&&end[2]>b[5]))continue;
    let lo=.015,hi=.98;
    for(let axis=0;axis<3;axis++){
     const min=b[axis*2],max=b[axis*2+1],d=delta[axis];
     if(Math.abs(d)<1e-8){if(start[axis]<min||start[axis]>max){lo=1;break;}}
     else{let a=(min-start[axis])/d,c=(max-start[axis])/d;if(a>c)[a,c]=[c,a];lo=Math.max(lo,a);hi=Math.min(hi,c);if(lo>hi)break;}
    }
    if(lo<=hi)return true;
   }
   return false;
  }
  let minShadow=1,maxShadow=0;
  for(let z=0;z<size;z++)for(let x=0;x<size;x++){
   const wx=x/(size-1)*width,wz=z/(size-1)*depth,col=[...ambient];let total=.002,visible=.002;
   for(const lamp of lights){
    if(!within(lamp.zone,wx,wz,.09))continue;
    const d2=(wx-lamp.at[0])**2+(wz-lamp.at[2])**2;
    const falloff=1/(2+d2*.62),reach=Math.max(0,1-d2/(lamp.radius*lamp.radius*2.5));
    for(let c=0;c<3;c++)col[c]+=lamp.color[c]*falloff*reach;
    const weight=(lamp.color[0]+lamp.color[1]+lamp.color[2])/3*falloff*reach;
    if(weight>.0001){total+=weight;const open=(blocked(wx,wz,lamp,-.10)?0:.5)+(blocked(wx,wz,lamp,.10)?0:.5);visible+=weight*(.28+.72*open);}
   }
   const edge=Math.min(wx,width-wx,wz,depth-wz),daylight=Math.exp(-edge/1.35)*.0038;
   for(let c=0;c<3;c++)col[c]+=daylight*[.62,.80,1][c];
   let contact=1;
   for(const [x0,x1,z0,z1]of footprints){const dx=Math.max(x0-wx,0,wx-x1),dz=Math.max(z0-wz,0,wz-z1);if(dx>.25||dz>.25)continue;contact=Math.min(contact,.68+.32*Math.min(1,Math.hypot(dx,dz)/.25));}
   const shade=THREE.MathUtils.clamp(visible/total*contact,.18,1);minShadow=Math.min(minShadow,shade);maxShadow=Math.max(maxShadow,shade);
   const i=(z*size+x)*4;for(let c=0;c<3;c++){bounce[i+c]=THREE.DataUtils.toHalfFloat(col[c]);shadow[i+c]=Math.round(shade*255);}bounce[i+3]=THREE.DataUtils.toHalfFloat(1);shadow[i+3]=255;
  }
  return {bounce,shadow,minShadow,maxShadow};
 }
 return {lights,addLight,bake,zoneAt,maxLights:MAX_LIGHTS};
}
