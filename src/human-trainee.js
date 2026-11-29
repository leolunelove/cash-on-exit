import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {createHumanCharacter} from './human-characters.js';
import {createHumanMaterial} from './human-lighting.js';
import {makeMarker,makeAirsoft} from './paintball-models.js';

/** Issued protective equipment over the same clothed human rig as the sites. */
export function createHumanTrainee(actor,weapon,splatMap,{paint=true}={}){
  const root=new THREE.Group(),body=new THREE.Group();root.add(body);
  const visual=createHumanCharacter({role:'trainee',id:'trainee-'+actor.id,materialAdapter:(source,{slot})=>createHumanMaterial(source,{slot,world:{actorLighting:'scene'}})});
  body.add(visual.root);
  const equipment=paint?makeMarker:makeAirsoft,ownedGeometry=[],ownedMaterials=[];
  const rubber=new THREE.MeshStandardMaterial({color:'#242a27',roughness:.86}),lens=new THREE.MeshStandardMaterial({color:'#384741',roughness:.28,metalness:.12});ownedMaterials.push(rubber,lens);
  const guard=new THREE.Group();
  function piece(size,at,material,radius=.014){const geometry=new RoundedBoxGeometry(...size,2,radius);ownedGeometry.push(geometry);const mesh=new THREE.Mesh(geometry,material);mesh.position.set(...at);guard.add(mesh);return mesh;}
  // Slim goggles and a ventilated lower guard retain the face's human outline.
  piece([.158,.056,.026],[0,.025,-.099],rubber);
  piece([.135,.038,.012],[0,.026,-.116],lens,.01);
  if(paint){
    piece([.138,.081,.048],[0,-.043,-.091],rubber,.022);
    const vent=new THREE.MeshStandardMaterial({color:'#111613',roughness:1});ownedMaterials.push(vent);
    for(let i=-2;i<=2;i++)piece([.008,.029,.004],[i*.020,-.044,-.117],vent,.002);
  }
  if(visual.anchors?.head)visual.anchors.head.add(guard);else guard.visible=false;
  const hitPaint=new THREE.Mesh(new THREE.PlaneGeometry(.29,.29),new THREE.MeshBasicMaterial({map:splatMap,color:actor.colour,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
  ownedGeometry.push(hitPaint.geometry);ownedMaterials.push(hitPaint.material);hitPaint.position.set(0,1.20,-.17);hitPaint.visible=false;body.add(hitPaint);
  const model={root,body,visual,marker:null,stage:0,hitPaint,shield:{visible:false},ring:{visible:false}};
  model.setWeapon=next=>{
    if(model.marker){model.marker.removeFromParent();if(model.marker.userData.weaponRig)model.marker.userData.weaponRig.dispose();else model.marker.traverse(mesh=>{if(mesh.isMesh)mesh.geometry.dispose();});}
    const marker=equipment(next);marker.position.set(0,.095,.04);marker.scale.setScalar(.85);
    (visual.hands?.right??body).add(marker);model.marker=marker;
  };
  model.setWeapon(weapon);
  model.update=(state,dt)=>{
    root.visible=state.active||state.respawn>1.9;root.position.set(state.x,0,state.z);root.rotation.y=state.yaw;
    visual.update({speed:Math.hypot(state.vx??0,state.vz??0),dead:!state.active,armed:true,aiming:state.active,phase:state.phase??0},dt);
    model.marker.rotation.x=state.reload>0?-.35:0;
  };
  model.dispose=()=>{if(model.marker?.userData.weaponRig)model.marker.userData.weaponRig.dispose();else model.marker?.traverse(mesh=>{if(mesh.isMesh)mesh.geometry.dispose();});visual.dispose();ownedGeometry.forEach(g=>g.dispose());ownedMaterials.forEach(m=>m.dispose());root.removeFromParent();};
  return model;
}
