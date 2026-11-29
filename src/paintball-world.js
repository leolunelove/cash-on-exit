import * as THREE from 'three';
import { COVER, ARENA, COLOURS } from './paintball-rules.js';

export function makeSplatTexture() {
  const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  g.fillStyle='white';g.beginPath();
  for(let i=0;i<=80;i++){const a=i/80*Math.PI*2,r=31+9*Math.sin(a*7+1)+5*Math.sin(a*13);const x=64+Math.cos(a)*r,y=64+Math.sin(a)*r;i?g.lineTo(x,y):g.moveTo(x,y);}g.closePath();g.fill();
  for(let i=0;i<25;i++){const a=i*2.399,r=40+(i%4)*6;g.beginPath();g.ellipse(64+Math.cos(a)*r,64+Math.sin(a)*r,1.3+i%3,2+i%4,a,0,Math.PI*2);g.fill();}
  return new THREE.CanvasTexture(c);
}

export async function createTrainingYard(renderer) {
  const scene=new THREE.Scene(),solid=[];
  scene.background=new THREE.Color('#9daeb5');scene.fog=new THREE.FogExp2('#9ba9ad',.008);
  const loader=new THREE.TextureLoader();const aniso=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  async function surface(folder,colour,repeat=1) {
    const [map,normalMap,roughnessMap]=await Promise.all(['baseColor','normal','arm'].map(async name=>{
      const t=await loader.loadAsync(`./tex-half/${folder}/${name}.jpg`);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);t.anisotropy=aniso;if(name==='baseColor')t.colorSpace=THREE.SRGBColorSpace;return t;
    }));
    return new THREE.MeshStandardMaterial({map,normalMap,roughnessMap,color:colour,roughness:.92,metalness:folder.includes('Metal')||folder.includes('Iron')?.32:0});
  }
  const [concrete,ground,metal,wood,sand]=await Promise.all([
    surface('damagedPlaster','#a5a8a2',2),surface('concreteFloorWorn001','#a6a69a',20),surface('rustyCorrugatedIron','#8c9997',2),surface('weatheredPeelingTimber','#82786a'),surface('concreteDebris','#a79a75'),
  ]);
  const black=new THREE.MeshStandardMaterial({color:'#242c2b',roughness:.8,metalness:.4});
  const sun=new THREE.DirectionalLight('#fff0d8',3.1);sun.position.set(-21,32,17);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-34;sun.shadow.camera.right=34;sun.shadow.camera.top=31;sun.shadow.camera.bottom=-31;sun.shadow.camera.far=90;sun.shadow.normalBias=.035;sun.shadow.bias=-.00025;sun.shadow.radius=3;scene.add(sun);
  scene.add(new THREE.HemisphereLight('#cfdfec','#6c6957',2.05));
  const sky=new THREE.Mesh(new THREE.SphereGeometry(190,24,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{top:{value:new THREE.Color('#708b9a')},bottom:{value:new THREE.Color('#d4d1bd')}},vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 top;uniform vec3 bottom;varying vec3 vP;void main(){float h=clamp(normalize(vP).y,0.,1.);gl_FragColor=vec4(mix(bottom,top,pow(h,.55)),1.);}'}));scene.add(sky);
  const plane=new THREE.Mesh(new THREE.BoxGeometry(ARENA.width+4,.2,ARENA.depth+4),ground);plane.position.y=-.1;plane.receiveShadow=true;scene.add(plane);solid.push(plane);
  function box(size,pos,material,collide=false){const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),material);mesh.position.set(...pos);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);if(collide)solid.push(mesh);return mesh;}
  function cylinder(radius,height,pos,material,segments=12){const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,height,segments),material);mesh.position.set(...pos);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);return mesh;}
  const wallMat=concrete.clone();wallMat.color.set('#7c857f');
  for(const [size,pos] of [[[49,3.8,.65],[0,1.9,-21.35]],[[49,3.8,.65],[0,1.9,21.35]],[[.65,3.8,42],[-24.35,1.9,0]],[[.65,3.8,42],[24.35,1.9,0]]])box(size,pos,wallMat,true);
  // Fencing above the perimeter keeps the exercise inside a believable compound.
  const wireCanvas=document.createElement('canvas');wireCanvas.width=wireCanvas.height=64;const w=wireCanvas.getContext('2d');w.strokeStyle='#292f2b';w.lineWidth=1.6;w.beginPath();w.moveTo(0,32);w.lineTo(32,0);w.lineTo(64,32);w.lineTo(32,64);w.closePath();w.stroke();
  const wire=new THREE.CanvasTexture(wireCanvas);wire.wrapS=wire.wrapT=THREE.RepeatWrapping;wire.repeat.set(80,4);
  const fenceMat=new THREE.MeshStandardMaterial({map:wire,transparent:true,alphaTest:.3,side:THREE.DoubleSide,color:'#777c73',roughness:1});
  for(const z of [-21.3,21.3]){const p=new THREE.Mesh(new THREE.PlaneGeometry(48,1.4),fenceMat);p.position.set(0,4.45,z);scene.add(p);for(let x=-24;x<=24;x+=4)cylinder(.035,1.6,[x,4.5,z],black);}
  for(const x of [-24.3,24.3]){const p=new THREE.Mesh(new THREE.PlaneGeometry(42,1.4),fenceMat);p.rotation.y=Math.PI/2;p.position.set(x,4.45,0);scene.add(p);for(let z=-20;z<=20;z+=4)cylinder(.035,1.6,[x,4.5,z],black);}
  const stripe=new THREE.MeshStandardMaterial({color:'#b5a865',roughness:.9});
  for(const b of COVER){
    const core=box([b.w,b.h,b.d],[b.x,b.h/2,b.z],b.type==='container'?metal.clone():b.type==='crate'?wood:b.type==='sandbags'?sand:concrete,true);
    if(b.colour)core.material.color.set(b.colour);
    if(b.type==='container'){
      for(let x=-b.w/2+.15;x<b.w/2;x+=.23)for(const side of [-1,1])box([.045,b.h-.12,.065],[b.x+x,b.h/2,b.z+side*(b.d/2+.025)],core.material);
      for(const z of [-1,1])box([b.w+.05,.10,.12],[b.x,b.h-.04,b.z+z*b.d/2],black);
      for(const offset of [-.25,.25])box([.045,b.h-.3,.055],[b.x+b.w/2+.02,b.h/2,b.z+offset*b.d],black);
      box([b.w*.4,.045,.035],[b.x,b.h*.72,b.z+b.d/2+.07],stripe);
    } else if(b.type==='barrier'){
      for(let i=-b.w/2+.3;i<b.w/2;i+=.7){const m=box([.13,.5,.04],[b.x+i,b.h*.52,b.z+b.d/2+.025],stripe);m.rotation.z=-.55;}
    } else if(b.type==='sandbags'){
      for(let row=0;row<3;row++)for(let i=0;i<5;i++){
        const bag=new THREE.Mesh(new THREE.CapsuleGeometry(.17,.30,3,6),sand);bag.rotation.z=Math.PI/2;bag.scale.set(1,1,.85);bag.position.set(b.x-b.w/2+.35+i*.65+(row%2)*.12,.18+row*.32,b.z+.05*Math.sin(i));bag.castShadow=true;scene.add(bag);
      }
      core.visible=false;core.castShadow=false;
    } else if(b.type==='barrels'){
      core.visible=false;core.castShadow=false;
      for(const dx of [-.5,.5])for(const dz of [-.5,.5]){cylinder(.36,1.08,[b.x+dx,.54,b.z+dz],metal);for(const h of [.12,.95])cylinder(.375,.055,[b.x+dx,h,b.z+dz],black);}
    } else if(b.type==='crate'){
      for(const h of [.2,b.h-.2])box([b.w+.04,.11,b.d+.04],[b.x,h,b.z],black);
    }
  }
  // Training lines and worn lane markings sit directly on the concrete.
  const chalk=new THREE.MeshBasicMaterial({color:'#d5cbb0',transparent:true,opacity:.42,depthWrite:false});
  for(const z of [-18.5,18.5])box([45,.008,.08],[0,.007,z],chalk);
  for(const x of [-21.5,21.5])box([.08,.008,36],[x,.007,0],chalk);
  for(let z=-18;z<18;z+=3)box([.06,.008,1.1],[0,.009,z],chalk);
  const orange=new THREE.MeshStandardMaterial({color:'#c6713e',roughness:.9});
  for(const [x,z] of [[-21,14],[-19,14],[21,-14],[19,-14],[-8,16],[10,-16]]){
    const cone=new THREE.Mesh(new THREE.ConeGeometry(.15,.45,12),orange);cone.position.set(x,.25,z);cone.castShadow=true;scene.add(cone);box([.38,.04,.38],[x,.02,z],black);
  }
  function sign(text,sub,width,height,pos,angle=0){
    const c=document.createElement('canvas');c.width=1024;c.height=256;const g=c.getContext('2d');g.fillStyle='#273633';g.fillRect(0,0,1024,256);g.strokeStyle='#b1b8a0';g.lineWidth=6;g.strokeRect(15,15,994,226);g.fillStyle='#d6d9cb';g.textAlign='center';g.font='bold 65px monospace';g.fillText(text,512,116);g.font='29px monospace';g.fillStyle='#c0b58d';g.fillText(sub,512,185);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshStandardMaterial({map:t,roughness:.8}));m.position.set(...pos);m.rotation.y=angle;scene.add(m);
  }
  sign('QUARANTINE / TRAINING','NON-LETHAL EXERCISE · MASKS ON',10,2.5,[0,2.25,-20.99]);
  sign('FIELD 02','SAFETY ON BEYOND THIS POINT',6,1.5,[0,2.2,20.99],Math.PI);
  sign('01','LIVE PRACTICE',2,.5,[-13,1.7,-3.45]);
  sign('02','EQUIPMENT BAY',2,.5,[13,1.7,6.55]);
  // The rest of the facility is visible beyond the yard, rather than an empty skybox.
  const distant=concrete.clone();distant.color.set('#58645f');
  box([31,8,12],[-8,4,-34],distant);box([15,6,18],[34,3,6],distant);
  for(let x=-20;x<6;x+=3)box([1.6,1.7,.1],[x,5.4,-27.94],black);
  for(let x=-17;x<6;x+=6)box([3.5,1.3,3], [x,8.6,-33],metal);
  const treeMat=new THREE.MeshStandardMaterial({color:'#34483e',roughness:1});const trunk=new THREE.MeshStandardMaterial({color:'#4c4c3e',roughness:1});
  for(let i=0;i<40;i++){
    const angle=i*2.399,r=43+(i%5)*3,x=Math.cos(angle)*r,z=Math.sin(angle)*r,h=7+(i%7)*.7;
    cylinder(.15,h*.55,[x,h*.275,z],trunk,6);
    for(let j=0;j<3;j++){const tree=new THREE.Mesh(new THREE.ConeGeometry(2.1-j*.38,h*.65,7),treeMat);tree.position.set(x,h*.4+j*h*.16,z);scene.add(tree);}
  }
  const splatMap=makeSplatTexture(),splats=[];
  function splat(point,normal,colour,size=.25){
    if(splats.length>=180){const old=splats.shift();scene.remove(old);old.material.dispose();old.geometry.dispose();}
    const material=new THREE.MeshStandardMaterial({map:splatMap,color:colour,transparent:true,depthWrite:false,roughness:.3,metalness:0,polygonOffset:true,polygonOffsetFactor:-3,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(size,size),material),n=new THREE.Vector3(normal.x,normal.y,normal.z);if(n.lengthSq()<.01)n.set(0,1,0);
    mesh.position.set(point.x,point.y,point.z).addScaledVector(n,.014);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),n);mesh.rotateZ(Math.random()*6.28);scene.add(mesh);splats.push(mesh);
  }
  // Old paint tells you this is a working practice field before the first shot.
  for(let i=0;i<60;i++){const b=COVER[i%COVER.length];const x=b.x+Math.sin(i*31.3)*b.w*.4,y=.25+(i%9)/9*Math.min(b.h-.3,1.6);splat({x,y,z:b.z+b.d/2+.01},{x:0,y:0,z:1},COLOURS[i%COLOURS.length],.18+(i%4)*.055);}
  scene.updateMatrixWorld(true);
  return {scene,solid,splat,splatMap,sun};
}
