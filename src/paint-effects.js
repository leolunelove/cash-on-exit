import * as THREE from 'three';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';

// One opaque impact core, radial filaments and separate droplets. Shared by
// projected surface paint, fabric hits and the camera's protective glass.
export function makePaintTexture(seed=1){
  let state=seed>>>0;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const g=canvas.getContext('2d'),cx=122+random()*12,cy=113+random()*12;
  g.fillStyle='#fff';g.strokeStyle='#fff';g.lineCap='round';
  const phase=random()*6.28;
  g.beginPath();
  for(let i=0;i<=160;i++){
    const a=i/160*Math.PI*2,r=28+7*Math.sin(a*5+phase)+4*Math.sin(a*11+phase*2)+3*Math.sin(a*19);
    const x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r;
    i?g.lineTo(x,y):g.moveTo(x,y);
  }g.closePath();g.fill();
  for(let i=0;i<19;i++){
    const a=random()*6.28,r=44+random()*43,inner=18+random()*12;
    g.lineWidth=1+random()*4;g.beginPath();g.moveTo(cx+Math.cos(a)*inner,cy+Math.sin(a)*inner);
    g.quadraticCurveTo(cx+Math.cos(a+.045)*r*.7,cy+Math.sin(a+.045)*r*.7,cx+Math.cos(a)*r,cy+Math.sin(a)*r);g.stroke();
    g.beginPath();g.ellipse(cx+Math.cos(a)*r,cy+Math.sin(a)*r,1+random()*2,2+random()*4,a+Math.PI/2,0,6.28);g.fill();
  }
  for(let i=0;i<82;i++){
    const a=random()*6.28,r=34+Math.sqrt(random())*76;
    g.globalAlpha=.55+random()*.45;g.beginPath();const size=.6+Math.pow(random(),2)*3.7;
    g.ellipse(cx+Math.cos(a)*r,cy+Math.sin(a)*r,size,size*(.7+random()),a,0,6.28);g.fill();
  }
  // Gravity pulls a few thin rivulets below the impact rather than rotating
  // the drips with the splash. Projector Y stays upright on vertical surfaces.
  g.globalAlpha=.9;
  for(let i=0;i<3;i++){
    const x=cx-18+random()*36,y=cy+18+random()*6,end=y+20+random()*51;
    g.lineWidth=1.3+random()*1.7;g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+2,y+14,x-2,end-12,x,end);g.stroke();
    g.beginPath();g.ellipse(x,end,2.1,3.3,0,0,6.28);g.fill();
  }
  g.globalAlpha=1;
  const texture=new THREE.CanvasTexture(canvas);texture.anisotropy=4;
  return texture;
}

export function createPaintEffects(scene,targets){
  const textures=Array.from({length:6},(_,i)=>makePaintTexture(4417+i*97)),marks=[],ray=new THREE.Raycaster();
  const z=new THREE.Vector3(0,0,1),up=new THREE.Vector3(0,1,0),right=new THREE.Vector3(),vertical=new THREE.Vector3(),basis=new THREE.Matrix4();
  const droplets=[],dummy=new THREE.Object3D(),tint=new THREE.Color();
  const spray=new THREE.InstancedMesh(new THREE.SphereGeometry(1,5,3),new THREE.MeshStandardMaterial({roughness:.22,metalness:0}),384);
  spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage);spray.frustumCulled=false;spray.count=0;scene.add(spray);
  let clock=0;
  function material(colour){const texture=textures[Math.floor(Math.random()*textures.length)];return new THREE.MeshPhysicalMaterial({map:texture,bumpMap:texture,bumpScale:.0008,color:colour,transparent:true,alphaTest:.035,depthWrite:false,roughness:.25,clearcoat:1,clearcoatRoughness:.12,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-2});}
  function remove(mark){mark.mesh.removeFromParent();mark.mesh.geometry.dispose();mark.mesh.material.dispose();}
  function orientation(normal){
    if(Math.abs(normal.y)<.95){right.crossVectors(up,normal).normalize();vertical.crossVectors(normal,right).normalize();basis.makeBasis(right,vertical,normal);return new THREE.Euler().setFromRotationMatrix(basis);}
    const q=new THREE.Quaternion().setFromUnitVectors(z,normal);q.multiply(new THREE.Quaternion().setFromAxisAngle(z,Math.random()*6.28));return new THREE.Euler().setFromQuaternion(q);
  }
  function burst(point,normal,colour){
    const n=new THREE.Vector3(normal.x,normal.y,normal.z).normalize();if(!n.lengthSq())n.set(0,0,1);
    right.crossVectors(Math.abs(n.y)>.9?z:up,n).normalize();vertical.crossVectors(n,right).normalize();
    for(let i=0;i<18;i++){
      const a=Math.random()*6.28,speed=.6+Math.random()*2.2;
      const velocity=n.clone().multiplyScalar(.25+Math.random()*1.25).addScaledVector(right,Math.cos(a)*speed).addScaledVector(vertical,Math.sin(a)*speed);
      droplets.push({pos:new THREE.Vector3(point.x,point.y,point.z).addScaledVector(n,.018),velocity,life:.16+Math.random()*.21,radius:.006+Math.random()*.009,colour});
    }
    if(droplets.length>384)droplets.splice(0,droplets.length-384);
  }
  function skinnedProjection(hit){
    const source=hit.object,geometry=source.geometry.clone(),positions=geometry.attributes.position,vertex=new THREE.Vector3();
    // DecalGeometry reads bind-pose attributes. Freeze the current deformation
    // at impact so a raised arm or turned torso receives paint on its skin.
    for(let i=0;i<positions.count;i++){source.getVertexPosition(i,vertex);positions.setXYZ(i,vertex.x,vertex.y,vertex.z);}
    geometry.morphAttributes={};geometry.deleteAttribute('skinIndex');geometry.deleteAttribute('skinWeight');geometry.computeVertexNormals();
    const frozen=new THREE.Mesh(geometry,source.material);frozen.matrixAutoUpdate=false;frozen.matrixWorld.copy(source.matrixWorld);
    const joints=new Map(),indices=source.geometry.attributes.skinIndex,weights=source.geometry.attributes.skinWeight;
    if(hit.face&&indices&&weights)for(const v of [hit.face.a,hit.face.b,hit.face.c])for(let i=0;i<4;i++){
      const joint=indices.getComponent(v,i),weight=weights.getComponent(v,i);joints.set(joint,(joints.get(joint)??0)+weight);
    }
    let dominant=null,most=0;for(const [joint,weight]of joints)if(weight>most){dominant=source.skeleton.bones[joint];most=weight;}
    return {surface:frozen,anchor:dominant,dispose:()=>geometry.dispose()};
  }
  function project(point,normal,colour,{root=null,size=.30,old=false,sprayPaint=true}={}){
    const n=new THREE.Vector3(normal.x,normal.y,normal.z).normalize();if(!n.lengthSq())return;
    const position=new THREE.Vector3(point.x,point.y,point.z);
    if(sprayPaint)burst(point,n,colour);
    const surfaces=root?[]:targets;
    if(root){root.updateWorldMatrix(true,false);root.updateMatrixWorld(true);root.traverse(m=>{if(m.isMesh&&m.visible&&!m.userData.paintDecal&&m.material.visible!==false&&!m.material.wireframe)surfaces.push(m);});}
    ray.set(position.clone().addScaledVector(n,.5),n.clone().negate());ray.far=.95;
    const hit=ray.intersectObjects(surfaces,false).find(h=>h.object.visible);
    if(!hit)return;
    const surfaceNormal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    const projected=hit.object.isSkinnedMesh?skinnedProjection(hit):null;
    const width=size*(.86+Math.random()*.32),geometry=new DecalGeometry(projected?.surface??hit.object,hit.point,orientation(surfaceNormal),new THREE.Vector3(width,width*1.12,.12));
    projected?.dispose();
    if(!geometry.attributes.position.count){geometry.dispose();return;}
    const mesh=new THREE.Mesh(geometry,material(colour));mesh.userData.paintDecal=true;mesh.renderOrder=2+marks.length*.0001;
    // A small fabric mark follows the bone carrying the struck triangle.
    // Keep its owner as root so respawn/clearBody still removes every mark.
    const anchor=projected?.anchor??root;
    if(anchor){geometry.applyMatrix4(anchor.matrixWorld.clone().invert());anchor.add(mesh);}else scene.add(mesh);
    const entry={mesh,born:clock-(old?30:0),root};marks.push(entry);
    if(old){mesh.material.roughness=.78;mesh.material.clearcoat=.18;}
    if(marks.length>220)remove(marks.shift());
    // A uniform stores several individual strikes instead of one billboard.
    if(root){const onBody=marks.filter(m=>m.root===root);if(onBody.length>12){const first=onBody[0];remove(first);marks.splice(marks.indexOf(first),1);}}
  }
  function clearBody(root){for(let i=marks.length-1;i>=0;i--)if(marks[i].root===root){remove(marks[i]);marks.splice(i,1);}}
  function update(dt){
    clock+=dt;
    for(let i=droplets.length-1;i>=0;i--){const d=droplets[i];d.life-=dt;if(d.life<=0){droplets.splice(i,1);continue;}d.velocity.y-=9.8*dt;d.pos.addScaledVector(d.velocity,dt);}
    spray.count=droplets.length;
    droplets.forEach((d,i)=>{dummy.position.copy(d.pos);dummy.scale.set(d.radius,d.radius*1.4,d.radius);dummy.updateMatrix();spray.setMatrixAt(i,dummy.matrix);spray.setColorAt(i,tint.set(d.colour));});
    spray.instanceMatrix.needsUpdate=true;if(spray.instanceColor)spray.instanceColor.needsUpdate=true;
    for(const m of marks){const dry=Math.min(1,(clock-m.born)/22);m.mesh.material.roughness=.25+dry*.53;m.mesh.material.clearcoat=1-dry*.82;}
  }
  return {project,burst,clearBody,update,textures};
}
