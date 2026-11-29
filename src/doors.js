// Physical doors stay visible and collidable while their latch releases and the
// leaf swings. Navigation opens only after the doorway has usable clearance.
import * as THREE from 'three';

const smooth=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
const iron=name=>/_iron$/.test(name);

// Hardware is often one merged mesh. Find its disconnected pieces, then turn
// only the horizontal lever pieces; plates and round knobs remain fixed.
function levers(mesh,normalAxis,tangentAxis){
 const geometry=mesh.geometry,position=geometry.attributes.position,normal=geometry.attributes.normal;
 if(!position||position.count>30000)return [];
 const parent=Array.from({length:position.count},(_,i)=>i),seen=new Map();
 const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 const join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a;};
 for(let i=0;i<position.count;i++){const key=[position.getX(i),position.getY(i),position.getZ(i)].map(v=>Math.round(v*1e5)).join(',');if(seen.has(key))join(i,seen.get(key));else seen.set(key,i);}
 const index=geometry.index,n=index?index.count:position.count;
 for(let i=0;i<n;i+=3){const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;join(a,b);join(a,c);}
 const groups=new Map(),point=new THREE.Vector3();
 for(let i=0;i<position.count;i++){const id=find(i);if(!groups.has(id))groups.set(id,{indices:[],bounds:new THREE.Box3()});const group=groups.get(id);group.indices.push(i);group.bounds.expandByPoint(point.fromBufferAttribute(position,i));}
 const pieces=[...groups.values()].map(g=>({...g,center:g.bounds.getCenter(new THREE.Vector3()),size:g.bounds.getSize(new THREE.Vector3())}));
 const plates=pieces.filter(p=>p.size.y>.1&&p.size.y<.35&&p.size[tangentAxis]<.12);
 const found=[];
 for(const p of pieces){
  if(p.size.y>.085||p.size[tangentAxis]<.09||p.size[tangentAxis]>.4||p.center.y<.65||p.center.y>1.5)continue;
  const nearest=plates.filter(q=>Math.abs(q.center[normalAxis]-p.center[normalAxis])<.08).sort((a,b)=>a.center.distanceToSquared(p.center)-b.center.distanceToSquared(p.center))[0];
  const pivot=p.center.clone();pivot[tangentAxis]=nearest?nearest.center[tangentAxis]:p.bounds.max[tangentAxis];
  const axis=new THREE.Vector3();axis[normalAxis]=1;
  const offset=p.center.clone().sub(pivot),sign=new THREE.Vector3().crossVectors(axis,offset).y>0?-1:1;
  found.push({...p,pivot,axis,sign,positions:p.indices.map(i=>new THREE.Vector3().fromBufferAttribute(position,i)),normals:normal?p.indices.map(i=>new THREE.Vector3().fromBufferAttribute(normal,i)):null});
 }
 return found;
}

export function createDoors({world,audio=null,actors=[]}){
 const doors={list:[],byId:{},nav:null,changed:null,opened:null,actors};
 const wallMat=new THREE.MeshBasicMaterial({visible:false});
 for(const d of world.meta.doors??[]){
  const parts=[];
  for(const p of d.parts){
   const mesh=world.scene.getObjectByName(p.name);if(!mesh)continue;
   if(p.hinge){mesh.geometry.translate(-p.hinge[0],0,-p.hinge[2]);mesh.position.set(p.hinge[0],0,p.hinge[2]);}
   mesh.frustumCulled=false;mesh.geometry.computeBoundingBox();
   const size=mesh.geometry.boundingBox.getSize(new THREE.Vector3()),tangentAxis=size.x>=size.z?'x':'z',normalAxis=tangentAxis==='x'?'z':'x';
   const part={mesh,swing:p.open!==undefined?THREE.MathUtils.degToRad(p.open):0,rise:p.rise??0,y0:mesh.position.y,stands:null,hinge:p.hinge?new THREE.Vector3(...p.hinge):null,tangentAxis,normalAxis,width:size[tangentAxis],handles:[],press:-1};
   if(iron(p.name)&&part.swing)part.handles=levers(mesh,normalAxis,tangentAxis);
   if(part.swing&&!iron(p.name)){
    mesh.rotation.y=part.swing;mesh.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(mesh);
    part.stands=[b.min.x-.03,b.max.x+.03,b.min.z-.03,b.max.z+.03];mesh.rotation.y=0;mesh.updateMatrixWorld(true);
   }
   parts.push(part);
  }
  const bars=(d.bars??[]).map(name=>world.scene.getObjectByName(name)).filter(Boolean).map(mesh=>{
   mesh.geometry.computeBoundingBox();const c=mesh.geometry.boundingBox.getCenter(new THREE.Vector3());mesh.geometry.translate(-c.x,-c.y,-c.z);mesh.position.copy(c);mesh.frustumCulled=false;
   return{mesh,at:c.clone(),v:new THREE.Vector3(),spin:new THREE.Vector3()};
  });
  if(!parts.length)continue;
  const [x0,x1,z0,z1]=d.rect,tall=d.tall??2.1;
  const wall=new THREE.Mesh(new THREE.BoxGeometry(x1-x0,tall,z1-z0),wallMat);wall.position.set((x0+x1)/2,tall/2,(z0+z1)/2);wall.name=`collide_door_${d.id}`;world.scene.add(wall);wall.updateMatrixWorld(true);
  const steel=d.kind==='shutter'||/steel/.test(parts[0].mesh.material?.name??'')||d.steel;
  const door={id:d.id,cost:d.cost??0,power:!!d.power,wired:!!d.power,kind:d.kind,steel:!!steel,at:d.at,rect:d.rect,tall,parts,bars,wall,open:false,passable:false,blocked:false,blockedBy:null,k:0,t:0,handlePress:0,latchWait:0,navStep:-1};
  doors.list.push(door);doors.byId[d.id]=door;
 }
 const resolve=value=>typeof value==='object'&&value!==null?doors.byId[value.id]:doors.byId[value];
 const turnHandle=(part,amount)=>{
  if(!part.handles.length||Math.abs(part.press-amount)<1e-6)return;part.press=amount;
  const position=part.mesh.geometry.attributes.position,normal=part.mesh.geometry.attributes.normal,q=new THREE.Quaternion(),v=new THREE.Vector3();
  for(const h of part.handles){q.setFromAxisAngle(h.axis,h.sign*.55*amount);h.indices.forEach((index,i)=>{v.copy(h.positions[i]).sub(h.pivot).applyQuaternion(q).add(h.pivot);position.setXYZ(index,v.x,v.y,v.z);if(normal&&h.normals){v.copy(h.normals[i]).applyQuaternion(q);normal.setXYZ(index,v.x,v.y,v.z);}});}
  position.needsUpdate=true;if(normal)normal.needsUpdate=true;part.mesh.geometry.computeBoundingBox();part.mesh.geometry.computeBoundingSphere();part.mesh.geometry.boundsTree?.refit();
 };
 const set=door=>{
  const e=smooth(door.k);
  for(const p of door.parts){turnHandle(p,door.handlePress);p.mesh.rotation.y=p.swing*e;p.mesh.position.y=p.y0+p.rise*e;p.mesh.updateMatrixWorld(true);}
 };
 const add=mesh=>{if(!world.solid.includes(mesh))world.solid.push(mesh);};
 const remove=mesh=>{const i=world.solid.indexOf(mesh);if(i>=0)world.solid.splice(i,1);};
 const leaves=door=>door.parts.filter(p=>!iron(p.mesh.name)&&(p.swing||p.rise));
 const matrix=new THREE.Matrix4(),inverse=new THREE.Matrix4(),rotation=new THREE.Quaternion(),euler=new THREE.Euler(),localFoot=new THREE.Vector3(),localHead=new THREE.Vector3(),scale=new THREE.Vector3(),translation=new THREE.Vector3();
 function bodies(){
  const list=typeof doors.actors==='function'?doors.actors():doors.actors;
  return (list??[]).filter(actor=>actor&&actor.active!==false&&!actor.dead&&!['gone','dead'].includes(actor.state)).map(actor=>{
   const object=actor.root??actor.group,position=actor.pos?.isVector3?actor.pos.clone():object?.getWorldPosition?object.getWorldPosition(new THREE.Vector3()):null;
   return position?{actor,position,radius:Math.max(.12,Number(actor.radius??actor.collisionRadius)||.32),height:Math.max(.8,Number(actor.collisionHeight)||1.75)}:null;
  }).filter(Boolean);
 }
 function clearance(part,k,body){
  const mesh=part.mesh,e=smooth(k);mesh.parent?.updateWorldMatrix(true,false);translation.copy(mesh.position);translation.y=part.y0+part.rise*e;
  euler.copy(mesh.rotation);euler.y=part.swing*e;rotation.setFromEuler(euler);matrix.compose(translation,rotation,mesh.scale);if(mesh.parent)matrix.premultiply(mesh.parent.matrixWorld);inverse.copy(matrix).invert();
  localFoot.copy(body.position).add(new THREE.Vector3(0,.12,0)).applyMatrix4(inverse);localHead.copy(body.position).add(new THREE.Vector3(0,body.height,0)).applyMatrix4(inverse);
  const box=mesh.geometry.boundingBox;if(Math.max(localFoot.y,localHead.y)<box.min.y||Math.min(localFoot.y,localHead.y)>box.max.y)return Infinity;
  matrix.decompose(translation,rotation,scale);const radius=(body.radius+.008)/Math.max(.0001,Math.min(Math.abs(scale.x),Math.abs(scale.z)));
  const x=localFoot.x-THREE.MathUtils.clamp(localFoot.x,box.min.x,box.max.x),z=localFoot.z-THREE.MathUtils.clamp(localFoot.z,box.min.z,box.max.z);
  return Math.hypot(x,z)-radius;
 }
 function sweep(door,wanted,actors){
  door.blocked=false;door.blockedBy=null;if(!actors.length||wanted<=door.k)return wanted;
  const panels=leaves(door),change=(wanted-door.k)*1.5;
  // At most 2 degrees / 3 cm between checks. Bisection then finds the first
  // contact, so even a long frame cannot jump a thin leaf through a body.
  const samples=Math.max(1,...panels.map(p=>Math.ceil(change*Math.max(Math.abs(p.swing)/.035,Math.abs(p.rise)/.03))));
  let safe=door.k;
  for(let i=1;i<=samples;i++){
   const next=THREE.MathUtils.lerp(door.k,wanted,i/samples);let struck=null;
   for(const p of panels){for(const body of actors){const after=clearance(p,next,body);if(after<0&&after<clearance(p,safe,body)-1e-6){struck={part:p,body};break;}}if(struck)break;}
   if(struck){
    let lo=safe,hi=next;for(let j=0;j<10;j++){const mid=(lo+hi)/2;if(clearance(struck.part,mid,struck.body)<0)hi=mid;else lo=mid;}
    door.blocked=true;door.blockedBy=struck.body.actor;return lo;
   }safe=next;
  }return wanted;
 }
 /** Optional rig movement constraint. The renderer's ray collider remains in
  * place; this adds the body's full width at a rotated leaf's thin corners. */
 doors.hold=(position,dx,dz,radius=.32)=>{
  if(!position?.isVector3||![dx,dz,radius].every(Number.isFinite))return[0,0];
  const near=[],start=position.clone(),at=start.clone(),candidate=start.clone(),blockedNormal=new THREE.Vector3(),normal=new THREE.Vector3(),body={position:at,radius,height:1.75};
  const bounds=new THREE.Box3(new THREE.Vector3(Math.min(start.x,start.x+dx)-radius-.04,start.y+.12,Math.min(start.z,start.z+dz)-radius-.04),new THREE.Vector3(Math.max(start.x,start.x+dx)+radius+.04,start.y+body.height,Math.max(start.z,start.z+dz)+radius+.04));
  for(const door of doors.list){
   const parts=door.open?leaves(door):[];
   if(!door.passable)parts.push({mesh:door.wall,swing:0,rise:0,y0:door.wall.position.y});
   for(const part of parts){part.mesh.geometry.computeBoundingBox();part.mesh.updateWorldMatrix(true,false);const b=part.mesh.geometry.boundingBox.clone().applyMatrix4(part.mesh.matrixWorld);if(bounds.intersectsBox(b))near.push({part,k:part.mesh===door.wall?0:door.k});}
  }
  if(!near.length)return[dx,dz];
  const allowed=next=>{
   for(const {part,k}of near){body.position=next;const after=clearance(part,k,body);if(after<0){
    body.position=at;if(after<clearance(part,k,body)+1e-7){
     // Slide on the current contact tangent. A normal sampled at the future
     // penetrated point traps a capsule on rounded panel tips and hinge ends:
     // its projected movement remains just inside the forbidden circle.
     const box=part.mesh.geometry.boundingBox;normal.set(localFoot.x-THREE.MathUtils.clamp(localFoot.x,box.min.x,box.max.x),0,localFoot.z-THREE.MathUtils.clamp(localFoot.z,box.min.z,box.max.z));
     if(normal.lengthSq()<1e-12){normal.set(box.max.x-box.min.x<box.max.z-box.min.z?1:0,0,box.max.x-box.min.x<box.max.z-box.min.z?0:1);}
     blockedNormal.copy(normal.transformDirection(matrix));return false;
    }
   }}
   return true;
  };
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.05)),sx=dx/steps,sz=dz/steps;
  for(let i=0;i<steps;i++){
   candidate.copy(at);candidate.x+=sx;candidate.z+=sz;
   if(allowed(candidate)){at.copy(candidate);continue;}
   const into=Math.min(0,sx*blockedNormal.x+sz*blockedNormal.z);candidate.copy(at);candidate.x+=sx-blockedNormal.x*into;candidate.z+=sz-blockedNormal.z*into;
   if(allowed(candidate)){at.copy(candidate);continue;}
   // Corners between two independent panels may leave one world component.
   for(const axis of Math.abs(sx)>Math.abs(sz)?['x','z']:['z','x']){candidate.copy(at);candidate[axis]+=axis==='x'?sx:sz;if(allowed(candidate))at.copy(candidate);}
  }return[at.x-start.x,at.z-start.z];
 };
 const leafRect=p=>{if(p.mesh.rotation.y===p.swing)return p.stands;const b=new THREE.Box3().setFromObject(p.mesh);return[b.min.x-.03,b.max.x+.03,b.min.z-.03,b.max.z+.03];};
 const tell=()=>{
  const gates={};for(const door of doors.list){gates[door.id]=door.passable?null:door.rect;door.parts.forEach((p,i)=>{if(p.stands)gates[`${door.id}:${i}`]=door.passable?leafRect(p):null;});}
  doors.nav?.shut(gates);doors.changed?.();
 };
 const shut=door=>{
  door.open=door.passable=door.blocked=false;door.blockedBy=null;door.power=door.wired;door.k=door.t=door.handlePress=door.latchWait=0;door.navStep=-1;set(door);
  for(const b of door.bars){b.mesh.visible=true;b.mesh.position.copy(b.at);b.mesh.rotation.set(0,0,0);b.v.set(0,0,0);b.spin.set(0,0,0);}
  add(door.wall);for(const p of door.parts)remove(p.mesh);
 };
 const hasClearance=door=>leaves(door).every(p=>p.rise?p.rise*smooth(door.k)>=Math.min(1.9,door.tall-.12):p.width*(1-Math.max(0,Math.cos(Math.abs(p.mesh.rotation.y))))>=Math.min(.68,p.width*.72));
 const updateCollision=door=>{
  for(const p of leaves(door))add(p.mesh);
  const passable=door.k>=1||hasClearance(door);if(passable){remove(door.wall);door.passable=true;}
  // Quantise nav refresh while a leaf moves. Player collision uses the actual
  // moving mesh every frame; creature routes use conservative leaf bounds.
  const step=door.passable?Math.floor(smooth(door.k)*8):-1,changed=step!==door.navStep;
  door.navStep=step;return changed;
 };
 /** World-space physical contact, nearest the supplied actor position. */
 doors.interactionTarget=(value,from=null,locked=null)=>{
  const door=resolve(value);if(!door)return null;
  const origin=from?.isVector3?from:Array.isArray(from)?new THREE.Vector3(...from):null,candidates=[];
  for(const p of door.parts){
   if(locked?.part&&locked.part!==p)continue;
   for(const h of p.handles){if(locked?.handle&&locked.handle!==h)continue;const q=new THREE.Quaternion().setFromAxisAngle(h.axis,h.sign*.55*door.handlePress),point=h.center.clone().sub(h.pivot).applyQuaternion(q).add(h.pivot);p.mesh.localToWorld(point);const normal=new THREE.Vector3();normal[p.normalAxis]=Math.sign(h.center[p.normalAxis])||1;normal.transformDirection(p.mesh.matrixWorld);candidates.push({point,normal,part:p,handle:h});}
  }
  if(!candidates.length){
   for(const p of leaves(door)){
    if(locked?.part&&locked.part!==p)continue;
    const b=p.mesh.geometry.boundingBox,point=b.getCenter(new THREE.Vector3());point.y=Math.min(1.15,door.tall*.48)-p.y0;
    if(p.swing)point[p.tangentAxis]=Math.abs(b.max[p.tangentAxis])>=Math.abs(b.min[p.tangentAxis])?b.max[p.tangentAxis]-.18:b.min[p.tangentAxis]+.18;
    for(const sign of [-1,1]){if(locked?.face&&locked.face!==sign)continue;const at=point.clone();at[p.normalAxis]=(b.min[p.normalAxis]+b.max[p.normalAxis])/2+sign*(b.max[p.normalAxis]-b.min[p.normalAxis])/2;const normal=new THREE.Vector3();normal[p.normalAxis]=sign;normal.transformDirection(p.mesh.matrixWorld);candidates.push({point:p.mesh.localToWorld(at),normal,part:p,face:sign});}
   }
  }
  if(!candidates.length)return{door,point:new THREE.Vector3(door.at[0],1.05,door.at[1]),normal:new THREE.Vector3(0,0,1),hinge:null,push:new THREE.Vector3(0,0,-1),kind:door.kind};
  if(origin)candidates.sort((a,b)=>a.point.distanceToSquared(origin)-b.point.distanceToSquared(origin));
  const chosen=candidates[0],p=chosen.part,hinge=p.hinge?p.mesh.localToWorld(new THREE.Vector3(0,0,0)):null;
  if(!locked&&origin&&chosen.normal.dot(origin.clone().sub(chosen.point))<0)chosen.normal.negate();
  const push=hinge?new THREE.Vector3(0,Math.sign(p.swing),0).cross(chosen.point.clone().sub(hinge)).setY(0).normalize():new THREE.Vector3(0,1,0);
  const leaf=leaves(door).find(q=>q===p||q.hinge&&p.hinge&&q.hinge.distanceToSquared(p.hinge)<1e-6)?.mesh??p.mesh;
  const mode=locked?.mode??(p.rise?'lift':origin&&push.dot(origin.clone().sub(chosen.point))>0?'pull':'push');
  return{door,point:chosen.point,normal:chosen.normal,hinge,push,kind:door.kind,part:p,handle:chosen.handle??null,face:chosen.face??null,leaf,mode};
 };
 /** Pre-commit hand contact. Once opening starts its latch animation owns it. */
 doors.pressHandle=(value,progress=0)=>{const door=resolve(value);if(!door||door.open||door.kind==='shutter'||!Number.isFinite(progress))return false;door.handlePress=THREE.MathUtils.clamp(progress,0,1);for(const p of door.parts)turnHandle(p,door.handlePress);return true;};
 /** Commit opening; `now` still bypasses animation for reset and diagnostics. */
 doors.open=(value,now=false,quiet=false)=>{
  const door=resolve(value);if(!door||door.open)return false;door.open=true;
  door.latchWait=door.kind==='shutter'?0:door.bars.length?.3:Math.max(.04,.18*(1-door.handlePress));
  door.pressAtOpen=door.handlePress;
  if(now){door.k=1;door.t=9;door.handlePress=0;set(door);updateCollision(door);for(const b of door.bars)b.mesh.visible=false;}
  else for(const p of leaves(door))add(p.mesh);
  doors.opened?.(door);if(!quiet)tell();if(now)return true;
  for(const b of door.bars){b.v.set((Math.random()-.5)*1.6,1.2+Math.random(),(Math.random()-.5)*1.6);b.spin.set((Math.random()-.5)*5,(Math.random()-.5)*3,(Math.random()-.5)*5);}
  const [x,z]=door.at;
  if(door.bars.length)audio?.at?.('boards',x,1.1,z,1,{ref:3});
  else if(door.parts.some(p=>p.handles.length))audio?.at?.('lever',x,1.05,z,.18,{ref:1.5});
  audio?.at?.(door.kind==='shutter'?'shutter':door.steel?'steeldoor':'creak',x,1.2,z,door.kind==='shutter'?.8:.5,{ref:3.5,when:door.latchWait});return true;
 };
 doors.reset=(open=false)=>{for(const door of doors.list){shut(door);if(open)doors.open(door.id,true,true);}tell();};
 doors.update=dt=>{
  if(!Number.isFinite(dt)||dt<=0)return;let dirty=false;const actors=bodies();
  for(const door of doors.list){
   if(!door.open||door.k>=1&&door.t>4)continue;const before=door.t;door.t+=dt;
   const duration=door.kind==='shutter'?2.6:door.steel?1.5:1.1,moving=Math.max(0,door.t-door.latchWait)-Math.max(0,before-door.latchWait);
   door.k=sweep(door,THREE.MathUtils.clamp(door.k+moving/duration,0,1),actors);
   door.handlePress=Math.max(door.pressAtOpen??0,smooth(door.t/Math.max(.04,door.latchWait)))*(1-smooth((door.t-door.latchWait)/.28));
   set(door);dirty=updateCollision(door)||dirty;
   for(const b of door.bars){if(!b.mesh.visible)continue;b.v.y-=9.8*dt;b.mesh.position.addScaledVector(b.v,dt);b.mesh.rotation.x+=b.spin.x*dt;b.mesh.rotation.y+=b.spin.y*dt;b.mesh.rotation.z+=b.spin.z*dt;if(b.mesh.position.y<-.6||door.t>=4)b.mesh.visible=false;}
  }
  if(dirty)tell();
 };
 doors.near=(x,z,reach=1.9,fit=null)=>{let best=null,by=reach;for(const door of doors.list){if(door.open||(fit&&!fit(door)))continue;const distance=Math.hypot(door.at[0]-x,door.at[1]-z);if(distance<by)[best,by]=[door,distance];}return best;};
 for(const door of doors.list)shut(door);
 return doors;
}
