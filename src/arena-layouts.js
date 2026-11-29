const block=(x,z,w,d,h=2.2,type='wall')=>({x,z,w,d,h,type});
const warehouse=[
  block(0,0,2.6,2.6,2.8,'tower'),
  block(-5,-4,.4,5),block(5,4,.4,5),block(-7,3,4,.4),block(7,-3,4,.4),
  block(-3,-8,5,.4),block(3,8,5,.4),block(-9,-7,3,2,1.2,'barrier'),block(9,7,3,2,1.2,'barrier'),
  block(-10,0,2,2,1.4,'crate'),block(10,0,2,2,1.4,'crate'),
  block(-8,8,3.5,1,1.0,'sandbags'),block(8,-8,3.5,1,1.0,'sandbags'),
];
const freight=[
  block(-5,-4,6.8,2.8,2.5,'container'),block(5,4,6.8,2.8,2.5,'container'),
  block(-5,4,2.8,6.8,2.5,'container'),block(5,-4,2.8,6.8,2.5,'container'),
  block(-10,-7,2,2,1.5,'crate'),block(10,7,2,2,1.5,'crate'),
  block(-10,4,1.1,3,1.1,'barrier'),block(10,-4,1.1,3,1.1,'barrier'),
  block(0,-9,3,1.1,1.1,'sandbags'),block(0,9,3,1.1,1.1,'sandbags'),
];
const testblock=[
  // Two opposing room shells, each with a centre doorway and open side exits.
  ...[-1,1].flatMap(s=>[
    block(-4.3,s*6.1,4.3,.45,2.6,'plaster'),block(4.3,s*6.1,4.3,.45,2.6,'plaster'),
    block(-6.3,s*8.8,.45,5.7,2.6,'plaster'),block(6.3,s*8.8,.45,5.7,2.6,'plaster'),
    block(0,s*11.4,12.5,.45,2.6,'plaster'),block(-1.8,s*9,.4,2.2,2.2,'plaster'),
  ]),
  block(-2.8,0,2.6,6.6,2.15,'bus'),block(3.2,1.5,2.2,4.5,1.75,'truck'),
  block(-11,0,1.2,4,1.1,'barrier'),block(11,0,1.2,4,1.1,'barrier'),
  block(-10,-8,2,2,1.3,'crate'),block(10,8,2,2,1.3,'crate'),
];
// Maintenance wing: two interrupted service spines make short loops around
// the plant rooms. Every solid is shared by rendering, projectile traces and AI.
const service=[
  ...[-1,1].flatMap(x=>[-1,1].map(z=>block(x*4,z*6,.42,7.8,2.95,'servicewall'))),
  block(-8,-2.3,4.8,.42,2.95,'servicewall'),block(8,2.3,4.8,.42,2.95,'servicewall'),
  block(-8.7,5.4,.42,4.6,2.95,'servicewall'),block(8.7,-5.4,.42,4.6,2.95,'servicewall'),
  block(0,-6.7,2.0,3.6,2.2,'cabinet'),block(0,6.7,2.0,3.6,2.2,'cabinet'),
  block(-.65,0,2.8,2.2,1.7,'machine'),
  block(-8,-7,2.2,1.8,1.5,'machine'),block(8,7,2.2,1.8,1.5,'machine'),
  block(-9,1.7,2,1.1,1.1,'barrier'),block(9,-1.7,2,1.1,1.1,'barrier'),
];
export const LAYOUTS={
  warehouse:{id:'warehouse',name:'Kill House',reference:'Killhouse',description:'Enclosed warehouse. Offset partitions, short lanes and a central observation tower.',width:30,depth:26,cover:warehouse,spawns:[[-12,10],[12,-10],[12,10],[-12,-10],[0,-10],[0,10],[-12,0],[12,0]]},
  freight:{id:'freight',name:'Freight',reference:'Shipment',description:'Container maze. Narrow cross lanes and blind corners beneath low steel trusses.',width:28,depth:24,cover:freight,spawns:[[-11,9],[11,-9],[11,9],[-11,-9],[0,-10],[0,10],[-12,0],[12,0]]},
  testblock:{id:'testblock',name:'Test Block',reference:'Nuketown',description:'Opposing room shells. A blocked central street and compressed side passages.',width:32,depth:26,cover:testblock,spawns:[[-12,10],[12,-10],[12,10],[-12,-10],[0,-8],[0,8],[-13,0],[13,0]]},
  service:{id:'service',name:'Service Wing',reference:'Original',description:'Plant rooms and service corridors. Tight utility loops, blind doors and humming machinery.',width:28,depth:24,cover:service,spawns:[[-11,9],[11,-9],[11,9],[-11,-9],[0,-10],[0,10],[-12,0],[12,0]]},
};
for(const m of Object.values(LAYOUTS))m.bounds=m.cover.map(b=>({min:{x:b.x-b.w/2,y:0,z:b.z-b.d/2},max:{x:b.x+b.w/2,y:b.h,z:b.z+b.d/2}}));
export const getLayout=id=>LAYOUTS[id]??LAYOUTS.warehouse;
export function layoutPreview(m){
  const boxes=m.cover.map(b=>`<rect x="${b.x-b.w/2+m.width/2}" y="${b.z-b.d/2+m.depth/2}" width="${b.w}" height="${b.d}" fill="${b.h>1.5?'#879084':'#535f56'}"/>`).join('');
  return `<svg viewBox="-1 -1 ${m.width+2} ${m.depth+2}" aria-hidden="true"><rect width="${m.width}" height="${m.depth}" fill="#101816" stroke="#768279" stroke-width=".35"/>${boxes}</svg>`;
}
