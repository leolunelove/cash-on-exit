import * as THREE from 'three';
import {makeAirsoft,makeMarker,makeTrainee} from './paintball-models.js';
import {AIRSOFT_WEAPONS,PAINTBALL_WEAPONS} from './training-modes.js';
import {makePaintTexture} from './paint-effects.js';
export async function createOperationsScene(canvas){
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.35));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
 const scene=new THREE.Scene();scene.background=new THREE.Color('#111912');scene.fog=new THREE.FogExp2('#121a14',.055);
 const camera=new THREE.PerspectiveCamera(41,1,.05,40);camera.position.set(2.5,1.8,5.8);camera.lookAt(-.2,1.35,0);
 const metal=new THREE.MeshStandardMaterial({color:'#333b2e',roughness:.87,metalness:.3}),dark=new THREE.MeshStandardMaterial({color:'#111912',roughness:.9}),wall=new THREE.MeshStandardMaterial({color:'#535b49',roughness:1});
 function box(x,y,z,w,h,d,m=metal){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;scene.add(o);return o;}
 box(0,-.08,0,14,.15,10,wall);box(0,2,-2.5,14,4,.2,wall);box(4.5,2,0,.2,4,8,wall);box(0,3.7,0,14,.15,9,dark);
 for(let x=-4;x<=3.2;x+=.68){box(x,1.3,-2.28,.62,2.5,.4);box(x,1.33,-2.04,.55,2.38,.035,dark);box(x,1.1,-2.005,.045,.14,.035);for(let n=0;n<6;n++)box(x,2.15-n*.055,-2.012,.35,.012,.012,metal);}
 const light=new THREE.SpotLight('#e5e5bd',85,12,.75,.6,1.6);light.position.set(2.8,3.35,2.0);light.target.position.set(2,1,0);light.castShadow=true;light.shadow.mapSize.set(1024,1024);scene.add(light,light.target);
 scene.add(new THREE.HemisphereLight('#a8c0af','#202218',.9));const rim=new THREE.PointLight('#d6b46a',5,7,2);rim.position.set(3.6,1.8,-1.3);scene.add(rim);
 const glow=new THREE.MeshStandardMaterial({color:'#d6dbba',emissive:'#d6dbba',emissiveIntensity:3});box(1.5,3.3,.0,2.3,.05,.12,glow);
 for(let z=-2;z<4;z+=1.5)box(0,3.5,z,10,.12,.1,dark);
 // Inspection bench, issued platforms, stacked kit and one waiting operator.
 box(2,.77,1.0,3,.12,.9);for(const x of [.6,3.4])box(x,.38,1,.08,.76,.65,dark);
 const marker=makeMarker(PAINTBALL_WEAPONS[0],'#6d7152');marker.position.set(2.8,.91,1.1);marker.rotation.set(0,Math.PI/2,-Math.PI/2);scene.add(marker);
 const rifle=makeAirsoft(AIRSOFT_WEAPONS[2]);rifle.position.set(1.6,.90,1.1);rifle.rotation.set(0,1.4,-1.55);scene.add(rifle);
 const actor={id:4,name:'4417',colour:'#a8ad80'},person=makeTrainee(actor,AIRSOFT_WEAPONS[2],makePaintTexture(),{paint:false});person.root.position.set(2.65,0,-.7);person.root.rotation.y=Math.PI+.2;person.shield.visible=person.ring.visible=false;scene.add(person.root);
 for(let i=0;i<3;i++){box(.1,.22+i*.37,-1.45,.8,.33,.65);box(.1,.3+i*.37,-1.1,.5,.05,.04,dark);}
 const c=document.createElement('canvas');c.width=768;c.height=256;const g=c.getContext('2d');g.fillStyle='#202a1e';g.fillRect(0,0,768,256);g.strokeStyle='#aab18e';g.strokeRect(8,8,752,240);g.fillStyle='#c2c7a9';g.font='bold 55px monospace';g.fillText('EQUIPMENT CONTROL',40,100);g.font='28px monospace';g.fillText('CLEAN / INSPECT / RETURN',40,169);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const sign=new THREE.Mesh(new THREE.PlaneGeometry(2.4,.8),new THREE.MeshStandardMaterial({map:t,roughness:1}));sign.position.set(1.5,2.95,-2.38);scene.add(sign);
 const resize=()=>{renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();};addEventListener('resize',resize);resize();
 let frame,last=0;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function render(now){frame=requestAnimationFrame(render);if(document.hidden||now-last<32)return;last=now;if(!reduced){person.body.position.y=Math.sin(now*.0008)*.004;camera.position.x=2.5+Math.sin(now*.0001)*.04;}renderer.render(scene,camera);}requestAnimationFrame(render);
 addEventListener('pagehide',()=>{cancelAnimationFrame(frame);renderer.dispose();},{once:true});
}
