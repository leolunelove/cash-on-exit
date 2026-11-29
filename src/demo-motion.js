// Original motion for this demo. No motion-capture recordings are used.
import * as THREE from 'three';

export function prepareMotion(gltf, info, who) {
  const model = gltf.scene;
  model.traverse(o => { o.name = o.name.replaceAll(':', ''); });
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const middle = bounds.getCenter(new THREE.Vector3());
  // Bring the source sculpt's feet onto the floor and centre its skeleton.
  for (const root of model.children) {
    root.position.x -= middle.x;
    root.position.z -= middle.z;
    root.position.y -= bounds.min.y;
  }
  model.updateMatrixWorld(true);
  const bones = [];
  model.traverse(o => {
    if (!o.isBone) return;
    bones.push({ bone:o, q:o.quaternion.clone(), p:o.position.clone(), inv:o.parent.getWorldQuaternion(new THREE.Quaternion()).invert() });
  });
  const heavy = who === 'heavy';
  const moves = ['idle','twitch','scream','walk','sprint','run','run2','run3','run4','run5','run6','crawl','crawl2','crawl3','attack','bite','hit','stumble','standup','death','dying','lunge','s1','w1','w5','f1','f5','a1','a3','p1','p2','p4','g1','g2','g9','g12'];
  gltf.animations = moves.map(name => {
    const walk = name === 'walk';
    const idle = ['idle','twitch','w1','w5'].includes(name);
    const attack = ['attack','bite','lunge','a1','a3','f1','scream'].includes(name);
    const flinch = ['hit','stumble','p2'].includes(name);
    const death = ['death','dying','g1','g2','g9','g12','p1'].includes(name);
    const duration = idle ? 3.2 : walk ? 1.65 : attack ? 1.15 : death ? 1.1 : heavy ? 1.05 : 0.86;
    const times = Array.from({length:33},(_,i)=>i*duration/32);
    const tracks=[];
    for (const {bone,q,p,inv} of bones) {
      const values=[];
      for (let i=0;i<33;i++) {
        const t=i/32, phase=t*Math.PI*2;
        let x=0,y=0,z=0;
        const side=bone.name.includes('Left')?1:-1;
        const s=Math.sin(phase+(side===1?0:Math.PI));
        if (/UpLeg$/.test(bone.name)) x=idle?0.015*s:(walk?0.32:0.67)*s;
        if (/LeftLeg$|RightLeg$/.test(bone.name)) x=idle?0:(walk?0.34:0.86)*Math.max(0,-s);
        if (/Foot$/.test(bone.name)) x=idle?0:-0.16*s;
        if (/Arm$/.test(bone.name)&&!/ForeArm/.test(bone.name)) { x=idle?0.025*s:0.28*s; z=side*(idle?0.04:0.1); }
        if (/ForeArm$/.test(bone.name)) x=idle?0.04:0.15+0.12*s;
        if (/Spine1$/.test(bone.name)) {x=idle?0.018*Math.sin(phase):0.10+0.035*Math.cos(phase*2);y=0.035*Math.sin(phase);z=0.03*Math.sin(phase);}
        if (/Head$/.test(bone.name)) {z=0.035*Math.sin(phase+1);y=idle?0.06*Math.sin(phase):0.02*Math.sin(phase);}
        if (attack) {
          const a=Math.sin(Math.PI*t);
          if (/Arm$/.test(bone.name)&&!/ForeArm/.test(bone.name)) x=-0.75*a;
          if (/Spine1$/.test(bone.name)) x=0.3*a;
        }
        if (flinch&&/Spine|Neck|Head/.test(bone.name)) x=-0.34*Math.sin(Math.PI*t);
        if (death&&/Hips$/.test(bone.name)) x=t*1.5;
        const axis=new THREE.Vector3(x,y,z);const angle=axis.length();
        const delta=angle>0?new THREE.Quaternion().setFromAxisAngle(axis.divideScalar(angle).applyQuaternion(inv),angle):new THREE.Quaternion();
        delta.multiply(q).toArray(values,values.length);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${bone.name}.quaternion`,times,values));
      if (/Hips$/.test(bone.name)) {
        const pos=[];
        times.forEach((_,i)=>{const t=i/32;pos.push(p.x,p.y+(death?-0.75*t:idle?0.008*Math.sin(t*Math.PI*2):0.025*Math.cos(t*Math.PI*4)),p.z);});
        tracks.push(new THREE.VectorKeyframeTrack(`${bone.name}.position`,times,pos));
      }
    }
    info.clips[name]={duration,speed:idle?0:walk?0.6:heavy?2.2:3.8,beat:0};
    return new THREE.AnimationClip(name,duration,tracks);
  });
  info.tall=bounds.max.y-bounds.min.y;
  return gltf;
}
