import * as THREE from 'three';

// All issued kit shares the same worn canvas, moulded rubber and phosphate
// finish. Small deterministic maps keep it consistent without asset downloads.
function surface(kind){
  const size=128,data=new Uint8Array(size*size*4);let seed=7819;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const n=random(),weave=(x%3===0?10:0)+(y%4===0?9:0);
    let value=kind==='fabric'?214+weave+(n-.5)*22:kind==='rubber'?218+(n-.5)*29:227+(n-.5)*18;
    if(kind==='metal'&&((y*13+x*3)%97===0||n>.993))value=255;
    const i=(y*size+x)*4;data[i]=data[i+1]=data[i+2]=Math.max(0,Math.min(255,value));data[i+3]=255;
  }
  const map=new THREE.DataTexture(data,size,size);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.colorSpace=THREE.SRGBColorSpace;map.needsUpdate=true;map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;map.generateMipmaps=true;map.repeat.set(kind==='fabric'?3:2,kind==='fabric'?3:2);return map;
}
const clothMap=surface('fabric'),metalMap=surface('metal'),rubberMap=surface('rubber');
export const KIT={
  fabric:new THREE.MeshStandardMaterial({color:'#59604e',map:clothMap,bumpMap:clothMap,bumpScale:.0013,roughness:.96}),
  vest:new THREE.MeshStandardMaterial({color:'#444c40',map:clothMap,bumpMap:clothMap,bumpScale:.001,roughness:.95}),
  webbing:new THREE.MeshStandardMaterial({color:'#757560',map:clothMap,roughness:.96}),
  rubber:new THREE.MeshStandardMaterial({color:'#262c27',map:rubberMap,bumpMap:rubberMap,bumpScale:.0005,roughness:.86}),
  steel:new THREE.MeshStandardMaterial({color:'#737a72',map:metalMap,metalness:.72,roughness:.53}),
  dark:new THREE.MeshStandardMaterial({color:'#39433d',map:metalMap,metalness:.42,roughness:.64}),
  polymer:new THREE.MeshStandardMaterial({color:'#414a3f',map:rubberMap,bumpMap:rubberMap,bumpScale:.0005,roughness:.81,metalness:.07}),
  tape:new THREE.MeshStandardMaterial({color:'#b2ad86',map:clothMap,roughness:1}),
  glass:new THREE.MeshStandardMaterial({color:'#142320',metalness:.48,roughness:.20}),
};
const labels=new Map();
export function kitLabel(text,{dark=false}={}){
  const key=`${dark}:${text}`;if(labels.has(key))return labels.get(key);
  const material=new THREE.MeshStandardMaterial({color:'#c5c7ad',roughness:.95,polygonOffset:true,polygonOffsetFactor:-2});
  if(typeof document!=='undefined'){
    const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');
    g.fillStyle=dark?'#252e28':'#95967d';g.fillRect(0,0,256,64);g.strokeStyle=dark?'#87917b':'#565e4d';g.lineWidth=3;g.strokeRect(4,4,248,56);
    g.fillStyle=dark?'#c2c5ab':'#26332b';g.textBaseline='middle';g.font='bold 27px monospace';g.textAlign='center';g.fillText(text,128,34,236);
    material.map=new THREE.CanvasTexture(c);material.map.colorSpace=THREE.SRGBColorSpace;
  }
  labels.set(key,material);return material;
}
