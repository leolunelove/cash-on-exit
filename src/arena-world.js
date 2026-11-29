import * as THREE from 'three';
import {makeSplatTexture} from './paintball-world.js';
import {createPaintEffects} from './paint-effects.js';
import {dressArena} from './arena-detail.js';

export async function createArenaWorld(renderer,layout,{paint=false,live=false}={}){
  const scene=new THREE.Scene(),solid=[],W=layout.width,D=layout.depth;
  scene.background=new THREE.Color('#161d1b');scene.fog=new THREE.FogExp2('#222b27',.033);
  const loader=new THREE.TextureLoader();
  async function surface(folder,colour,repeat=1){
    const maps=await Promise.all(['baseColor','normal','arm'].map(async name=>{const t=await loader.loadAsync(`./tex-half/${folder}/${name}.jpg`);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());if(name==='baseColor')t.colorSpace=THREE.SRGBColorSpace;return t;}));
    return new THREE.MeshStandardMaterial({map:maps[0],normalMap:maps[1],roughnessMap:maps[2],color:colour,roughness:.94});
  }
  const [concrete,ground,metal,wood,sand]=await Promise.all([surface('damagedPlaster','#81877a',2),surface('concreteFloorWorn001','#77776a',14),surface('rustyCorrugatedIron','#59615b',2),surface('weatheredPeelingTimber','#716952',2),surface('concreteDebris','#7a765d',2)]);
  const dark=new THREE.MeshStandardMaterial({color:'#202823',roughness:.78,metalness:.4}),hazard=new THREE.MeshStandardMaterial({color:'#9b8b53',roughness:.92});
  const sun=new THREE.DirectionalLight('#d5d7b8',1.7);sun.position.set(-8,18,9);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-22,right:22,top:20,bottom:-20,far:70});sun.shadow.normalBias=.035;scene.add(sun);
  scene.add(new THREE.HemisphereLight('#a1b7b3','#3d4035',live?.48:.68));
  function box(size,pos,mat,collide=false){const m=new THREE.Mesh(new THREE.BoxGeometry(...size),mat);m.position.set(...pos);m.castShadow=true;m.receiveShadow=true;scene.add(m);if(collide)solid.push(m);return m;}
  function pipe(r,length,pos,mat=dark,axis='x'){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,length,10),mat);if(axis==='x')m.rotation.z=Math.PI/2;if(axis==='z')m.rotation.x=Math.PI/2;m.position.set(...pos);scene.add(m);return m;}
  box([W+1,.2,D+1],[0,-.1,0],ground,true);
  for(const [size,pos]of [[[W+.8,3.8,.5],[0,1.9,-D/2-.25]],[[W+.8,3.8,.5],[0,1.9,D/2+.25]],[[.5,3.8,D],[-W/2-.25,1.9,0]],[[.5,3.8,D],[W/2+.25,1.9,0]]])box(size,pos,concrete,true);
  // Low, broken-up roof rather than an open-sky arena. A narrow skylight is the
  // only view beyond the compound; trusses and conduits crowd the headroom.
  const roof=metal.clone();roof.color.set('#343d35');
  for(const x of [-1,1])box([W/2-1,.15,D+1],[x*(W/4+.5),3.85,0],roof);
  if(layout.id==='service')box([2.05,.15,D+1],[0,3.7,0],roof);
  for(let z=-D/2+1;z<D/2;z+=3.2){box([W,.18,.14],[0,3.48,z],dark);pipe(.055,W,[0,3.27,z+.4]);}
  for(const x of [-W/2+.4,W/2-.4])pipe(.07,D,[x,2.95,0],dark,'z');
  const lightMat=new THREE.MeshStandardMaterial({color:'#a6b5a1',emissive:'#acc0a2',emissiveIntensity:live?2:3});
  for(const x of [-W*.28,W*.28])for(const z of [-D*.32,0,D*.32]){
    box([1.4,.07,.23],[x,3.3,z],dark);box([1.25,.025,.14],[x,3.25,z],lightMat);
    const light=new THREE.PointLight('#c2cfb4',live?16:24,12,2);light.position.set(x,3.05,z);scene.add(light);
  }
  for(const [i,b] of layout.cover.entries()){
    let mat=['container','bus','truck'].includes(b.type)?metal.clone():['cabinet','machine'].includes(b.type)?metal:b.type==='crate'||b.type==='wall'?wood:b.type==='sandbags'?sand:concrete;
    if(b.type==='container')mat.color.set(i%2?'#62594c':'#4b5953');
    const core=box([b.w,b.h,b.d],[b.x,b.h/2,b.z],mat,true);
    if(b.type==='container'){
      for(let x=-b.w/2+.1;x<b.w/2;x+=.25)for(const side of [-1,1])box([.04,b.h-.12,.05],[b.x+x,b.h/2,b.z+side*(b.d/2+.025)],mat);
      for(const z of [-1,1])box([b.w,.07,.08],[b.x,b.h-.04,b.z+z*b.d/2],dark);
    }else if(b.type==='tower'){
      core.visible=true;
      for(const x of [-1,1])for(const z of [-1,1])box([.16,b.h,.16],[b.x+x*b.w*.4,b.h/2,b.z+z*b.d*.4],wood);
      box([b.w,.15,b.d],[b.x,2.15,b.z],wood);
      for(const z of [-1,1])box([b.w,.5,.10],[b.x,2.48,b.z+z*b.d/2],wood);
      for(const x of [-1,1])box([.10,.5,b.d],[b.x+x*b.w/2,2.48,b.z],wood);
      box([b.w,.07,b.d],[b.x,2.84,b.z],metal);
    }else if(b.type==='bus'||b.type==='truck'){
      for(let z=-b.d/2+.5;z<b.d/2-.3;z+=.8)for(const side of [-1,1])box([.025,.45,.55],[b.x+side*(b.w/2+.02),b.h*.75,b.z+z],dark);
      for(const z of [-b.d*.32,b.d*.32])for(const side of [-1,1]){const tyre=pipe(.27,.16,[b.x+side*b.w/2,.27,b.z+z],dark);tyre.rotation.z=Math.PI/2;}
      box([b.w+.02,.07,b.d],[b.x,.7,b.z],hazard);
    }else if(b.type==='sandbags'){
      for(let row=0;row<3;row++)for(let n=0;n<5;n++){const bag=new THREE.Mesh(new THREE.CapsuleGeometry(.14,.32,3,6),sand);bag.rotation.z=Math.PI/2;bag.position.set(b.x-b.w/2+.35+n*.64+(row%2)*.1,.16+row*.29,b.z);scene.add(bag);bag.castShadow=true;}core.visible=false;core.castShadow=false;
    }else if(b.type==='barrier'){
      for(let x=-b.w/2+.2;x<b.w/2;x+=.6){const stripe=box([.12,.45,.02],[b.x+x,b.h*.5,b.z+b.d/2+.015],hazard);stripe.rotation.z=-.5;}
    }else if(b.type==='crate')for(const y of [.12,b.h-.12])box([b.w+.02,.07,b.d+.02],[b.x,y,b.z],dark);
  }
  function sign(text,sub,pos,angle=0,width=5){const c=document.createElement('canvas');c.width=1024;c.height=256;const g=c.getContext('2d');g.fillStyle='#18251e';g.fillRect(0,0,1024,256);g.strokeStyle='#798276';g.lineWidth=5;g.strokeRect(12,12,1000,232);g.fillStyle='#bbc0ab';g.textAlign='center';g.font='bold 56px monospace';g.fillText(text,512,108);g.font='29px monospace';g.fillText(sub,512,177);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(width,width/4),new THREE.MeshStandardMaterial({map:t,roughness:1}));m.position.set(...pos);m.rotation.y=angle;scene.add(m);}
  sign('QUARANTINE / READINESS',live?'CONTAINMENT PROTOCOL / LIVE RELEASE':'FORCE-ON-FORCE / TRAINING AMMUNITION',[0,2.55,-D/2+.02],0,7);
  sign(layout.name.toUpperCase(),'ACCESS CONTROL / OBSERVATION',[0,2.55,D/2-.02],Math.PI,5);
  const detail=dressArena(scene,layout,{dark,hazard,metal,concrete},live);
  const gates=[];
  for(const [sx,sz]of layout.spawns){
    const onX=Math.abs(sx)/(W/2)>Math.abs(sz)/(D/2),side=Math.sign(onX?sx:sz)||1;
    const root=new THREE.Group();root.position.set(onX?side*(W/2-.03):sx,0,onX?sz:side*(D/2-.03));root.rotation.y=onX?-side*Math.PI/2:side>0?Math.PI:0;scene.add(root);
    const opening=new THREE.Mesh(new THREE.PlaneGeometry(2.6,2.7),new THREE.MeshBasicMaterial({color:'#080d0a'}));opening.position.set(0,1.35,.012);root.add(opening);
    const shutter=new THREE.Mesh(new THREE.BoxGeometry(2.6,2.7,.10),metal);shutter.position.set(0,1.35,.08);root.add(shutter);
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(.45,.12,.12),new THREE.MeshStandardMaterial({color:'#7b382d',emissive:'#9f3422',emissiveIntensity:.7}));lamp.position.set(0,2.95,.10);root.add(lamp);gates.push({shutter,lamp});
    detail.plaque('RELEASE '+String(gates.length).padStart(2,'0'),live?'CONTAINMENT / KEEP CLEAR':'STAND BY FOR FIELD CONTROL',[root.position.x+(onX?-side*.18:0),3.18,root.position.z+(onX?0:-side*.18)],root.rotation.y,2.3,.25);
    for(const x of [-1.5,1.5]){const post=new THREE.Mesh(new THREE.BoxGeometry(.18,3,.18),hazard);post.position.set(x,1.5,.13);root.add(post);}
  }
  const grit=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),sand,150),obj=new THREE.Object3D();
  for(let i=0;i<150;i++){obj.position.set(Math.sin(i*12.317)*(W/2-.5),.018,Math.sin(i*3.13+.6)*(D/2-.5));obj.scale.set(.04+(i%5)*.025,.025,.025+(i%3)*.04);obj.rotation.y=i;obj.updateMatrix();grit.setMatrixAt(i,obj.matrix);}scene.add(grit);
  const paintTargets=[];scene.traverse(m=>{if(m.isMesh&&!m.isInstancedMesh&&m.visible&&m.material&&!m.material.transparent)paintTargets.push(m);});
  const paintEffects=paint?createPaintEffects(scene,paintTargets):null;
  const splatMap=paintEffects?.textures[0]??makeSplatTexture(),splats=[];
  function splat(point,normal,colour,size=.2,options={}){
    if(paintEffects){paintEffects.project(point,normal,colour,{size,...options});return;}
    if(splats.length>=100){const old=splats.shift();scene.remove(old);old.geometry.dispose();old.material.dispose();}
    const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.MeshStandardMaterial({map:splatMap,color:colour,transparent:true,depthWrite:false,roughness:.7,polygonOffset:true,polygonOffsetFactor:-3,side:THREE.DoubleSide}));const n=new THREE.Vector3(normal.x,normal.y,normal.z);if(n.lengthSq()<.01)n.set(0,1,0);m.position.set(point.x,point.y,point.z).addScaledVector(n,.01);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),n);m.rotateZ(Math.random()*6.28);scene.add(m);splats.push(m);
  }
  scene.updateMatrixWorld(true);
  if(paint)for(let i=0;i<24;i++){const b=layout.cover[i%layout.cover.length];splat({x:b.x+Math.sin(i*7)*b.w*.3,y:.3+i%5*.25,z:b.z+b.d/2+.015},{x:0,y:0,z:1},['#928b48','#8d593a','#697b51'][i%3],.24+(i%4)*.04,{old:true,sprayPaint:false});}
  function attachTorch(camera){const torch=new THREE.SpotLight('#e4e4ca',12,22,.53,.6,1.5);torch.position.set(.08,-.17,-.85);torch.target.position.set(0,-.05,-10);camera.add(torch,torch.target);return torch;}
  function release(on){for(const g of gates){g.shutter.position.y=on?3.4:1.35;g.lamp.material.emissiveIntensity=on?3:.5;}}
  scene.updateMatrixWorld(true);return {scene,solid,splat,splatMap,sun,attachTorch,release,paintEffects};
}
