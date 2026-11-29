import * as THREE from 'three';
import {KIT} from './asset-materials.js';

const DURATION=.88;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

// A separate support hand, attached to the camera so it brushes the visor
// rather than reaching toward a point in the arena.
function makeWipingHand(){
  const root=new THREE.Group();
  const glove=KIT.rubber;
  const pads=KIT.dark;
  const fabric=KIT.fabric;
  const seam=KIT.webbing;
  const add=(geometry,material,x,y,z)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.frustumCulled=false;m.castShadow=false;root.add(m);return m;};
  add(new THREE.CapsuleGeometry(.046,.16,4,10),fabric,0,-.19,0).scale.set(1,1,.82);
  add(new THREE.CylinderGeometry(.047,.046,.046,10),pads,0,-.075,.001);
  add(new THREE.BoxGeometry(.065,.028,.009),glove,0,-.075,.037);
  add(new THREE.BoxGeometry(.044,.004,.003),seam,0,-.073,.043);
  add(new THREE.SphereGeometry(1,14,10),glove,0,-.005,0).scale.set(.050,.068,.024);
  add(new THREE.BoxGeometry(.077,.046,.012),pads,0,.016,.022);
  // Slightly bent fingers: individual tips and knuckle pads keep the
  // silhouette recognisable even during the short pass across the glass.
  for(let i=0;i<4;i++){
    const x=-.034+i*.022,length=[.065,.081,.085,.074][i];
    const finger=add(new THREE.CapsuleGeometry(.0115,length-.023,3,8),glove,x,.051+length/2,-.001);
    finger.rotation.x=-.10;finger.rotation.z=(1.5-i)*.035;
    add(new THREE.SphereGeometry(.0125,8,6),pads,x,.065,.012).scale.set(1,.85,.55);
    const stitch=add(new THREE.BoxGeometry(.002,length*.44,.002),seam,x,.084,.010);stitch.rotation.z=(1.5-i)*.035;
  }
  const thumb=add(new THREE.CapsuleGeometry(.015,.047,3,8),glove,.059,.014,-.003);thumb.rotation.z=-.65;thumb.rotation.x=-.28;
  add(new THREE.SphereGeometry(.017,10,8),pads,.047,-.004,.013).scale.set(1,1,.55);
  root.visible=false;return root;
}

export function createVisorWipe(camera,paintLayer){
  const hand=makeWipingHand();camera.add(hand);
  let elapsed=0,active=false,stains=[],smears=[];
  const hasPaint=()=>!!paintLayer.querySelector('.pb-lens-paint');
  function begin(){
    if(active)return false;
    elapsed=0;active=true;
    const width=paintLayer.clientWidth;
    // Capture just the paint present when the hand lifts. New hits during a
    // wipe remain on the visor and can be cleared with the next pass.
    stains=[...paintLayer.querySelectorAll('.pb-lens-paint')].map(element=>{
      const box=element.getBoundingClientRect();
      return {element,left:box.left,width:box.width,top:box.top,height:box.height,viewport:width,smeared:false};
    });
    return true;
  }
  function smear(stain){
    const element=document.createElement('div');element.className='pb-visor-smear';
    element.style.setProperty('--paint',stain.element.style.getPropertyValue('--paint'));
    element.style.left=(stain.left+stain.width*.28)+'px';element.style.top=(stain.top+stain.height*.36)+'px';
    element.style.width=Math.min(stain.viewport*.32,stain.width*1.25)+'px';element.style.height=(stain.height*.30)+'px';
    paintLayer.append(element);smears.push({element,age:0});
    if(smears.length>6)smears.shift().element.remove();
  }
  function update(dt,visible=true){
    hand.visible=active&&visible;
    for(let i=smears.length-1;i>=0;i--){const s=smears[i];s.age+=dt;s.element.style.opacity=(.28*Math.max(0,1-s.age/1.65)).toFixed(3);if(s.age>=1.65){s.element.remove();smears.splice(i,1);}}
    if(!active)return 0;
    elapsed=Math.min(DURATION,elapsed+dt);
    const lift=smooth(elapsed/.19),sweep=smooth((elapsed-.17)/.46),lower=smooth((elapsed-.65)/.23);
    hand.position.set(THREE.MathUtils.lerp(-.38,.43,sweep),-.43*(1-lift)+.015+Math.sin(sweep*Math.PI)*.035-lower*.52,-.32+Math.sin(sweep*Math.PI)*.018);
    hand.rotation.set(-.16+.14*sweep,-.15+.25*sweep,-.48+.7*sweep+lower*.25);
    for(const stain of stains){
      if(!stain.element.isConnected)continue;
      const edge=THREE.MathUtils.lerp(-.15,1.2,sweep)*stain.viewport;
      const cleared=Math.max(0,Math.min(1,(edge-stain.left)/stain.width));
      if(cleared>0&&!stain.smeared){stain.smeared=true;smear(stain);}
      stain.element.style.clipPath=`inset(0 0 0 ${cleared*100}%)`;
    }
    if(elapsed>=DURATION){for(const s of stains)s.element.remove();stains=[];active=false;hand.visible=false;}
    return lift*(1-lower);
  }
  function reset(){
    for(const s of stains){s.element.style.clipPath='';}stains=[];
    for(const s of smears)s.element.remove();smears=[];
    active=false;elapsed=0;hand.visible=false;
  }
  return {begin,update,reset,hasPaint,get active(){return active;}};
}
