import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Authored furnishings for the three compact interiors. Coordinates, support
 * surfaces and local footprints match contract-world's original helper API.
 * All transforms are applied before shape() bakes world-space UVs. The caller
 * owns geometry, materials, batching and lighting; no hidden scene is created.
 */
export function createInteriorFurniture({shape,box,mat,material,addLight}){
  // Furniture shares the timber source, but a finished surface should not
  // inherit the floor's weathered-plank contrast and deep normal relief.
  const timber=material('furniture_timber','#8c765d','wood',1);
  const darkTimber=material('furniture_dark_timber','#554b3e','wood',1);
  for(const [m,mix]of [[timber,.25],[darkTimber,.30]]){
    if(m.uniforms?.uPhotoMix)m.uniforms.uPhotoMix.value=mix;
    if(m.uniforms?.uNormal)m.uniforms.uNormal.value=.07;
    if(m.uniforms?.uRoughness)m.uniforms.uRoughness.value=.48;
  }
  mat={...mat,wood:timber,darkwood:darkTimber};
  const linen=material('furniture_linen','#c4c2b2','carpet',2.5);
  const ceramic=material('furniture_ceramic','#c8cec3','plaster',1);
  const leaf=material('furniture_leaf','#49644c','plaster',2);
  const leafShade=material('furniture_leaf_shade','#354d3b','plaster',2);
  for(const [m,rough]of [[ceramic,.24],[leaf,.57],[leafShade,.66]]){
    if(m.uniforms?.uRoughness)m.uniforms.uRoughness.value=rough;
    if(m.uniforms?.uPhotoMix)m.uniforms.uPhotoMix.value=0;
    if(m.uniforms?.uNormal)m.uniforms.uNormal.value=0;
  }
  const plain=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
  const round=(w,h,d,r=.012)=>new RoundedBoxGeometry(w,h,d,1,Math.min(r,w*.3,h*.46,d*.3));
  function soft(w,h,d,r=.03,seed=0){
    const g=round(w,h,d,r),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),top=Math.max(0,y/(h*.5)),edge=Math.max(Math.abs(x)/(w*.5),Math.abs(z)/(d*.5));
      const depression=Math.sin((x/w+.5)*Math.PI)*Math.sin((z/d+.5)*Math.PI);
      p.setY(i,y-top*Math.min(h*.085,.012)*depression-top*.0017*Math.sin(x*29+z*19+seed)*(1-edge));
    }
    g.computeVertexNormals();return g;
  }
  function frame(x,z,yaw=0){
    const c=Math.cos(yaw),s=Math.sin(yaw),at=(dx,y,dz)=>[x+dx*c+dz*s,y,z-dx*s+dz*c];
    function part(name,geo,offset,finish=mat.metal,{collision=true,rotate=null}={}){
      if(rotate)geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotate)));
      return shape(name,geo,at(...offset),finish,{rotation:yaw,collision});
    }
    const block=(name,offset,size,finish=mat.metal,r=0,collision=true)=>part(name,r?round(...size,r):plain(...size),offset,finish,{collision});
    function pipe(name,points,r=.009,finish=mat.metal,collision=false){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));return part(name,new THREE.TubeGeometry(curve,Math.max(5,points.length*3),r,5,false),[0,0,0],finish,{collision});}
    function cylinder(name,offset,r,length,finish=mat.metal,axis='y',collision=true,r2=r){
      return part(name,new THREE.CylinderGeometry(r,r2,length,12),offset,finish,{collision,rotate:axis==='x'?[0,0,Math.PI/2]:axis==='z'?[Math.PI/2,0,0]:null});
    }
    return {at,part,block,pipe,cylinder};
  }
  function seam(f,name,w,d,y,z=0,x=0,finish=mat.dark){
    const r=Math.min(.035,w*.12,d*.12),a=w/2,b=d/2,curve=new THREE.CurvePath(),p=(xx,zz)=>new THREE.Vector3(xx+x,y,zz+z);
    const line=(x0,z0,x1,z1)=>curve.add(new THREE.LineCurve3(p(x0,z0),p(x1,z1)));
    const corner=(x0,z0,cx,cz,x1,z1)=>curve.add(new THREE.QuadraticBezierCurve3(p(x0,z0),p(cx,cz),p(x1,z1)));
    line(-a+r,-b,a-r,-b);corner(a-r,-b,a,-b,a,-b+r);line(a,-b+r,a,b-r);corner(a,b-r,a,b,a-r,b);line(a-r,b,-a+r,b);corner(-a+r,b,-a,b,-a,b-r);line(-a,b-r,-a,-b+r);corner(-a,-b+r,-a,-b,-a+r,-b);
    f.part(name,new THREE.TubeGeometry(curve,28,.0018,4,true),[0,0,0],finish,{collision:false});
  }
  function handle(f,name,x,y,z,w=.11,vertical=false){
    const points=vertical?[[x,y-w/2,z+.012],[x,y-w/2+.01,z],[x,y+w/2-.01,z],[x,y+w/2,z+.012]]:[[x-w/2,y,z+.012],[x-w/2+.01,y,z],[x+w/2-.01,y,z],[x+w/2,y,z+.012]];
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),false,'catmullrom',0);
    f.part(name,new THREE.TubeGeometry(curve,12,.006,5,false),[0,0,0],mat.metal,{collision:false});
  }

  function desk(x,z,rotation=0,medical=false){
    const f=frame(x,z,rotation),top=medical?mat.white:mat.wood;
    f.block('desk',[0,.74,0],[1.45,.06,.70],top,.011);
    f.block('desk_edge',[0,.711,0],[1.42,.012,.67],medical?mat.trim:mat.darkwood,.002);
    for(const side of [-1,1]){
      for(const zz of [-.26,.26]){f.block('desk_leg',[side*.61,.348,zz],[.038,.696,.038],mat.metal,.003);f.block('desk_foot',[side*.61,.015,zz],[.045,.03,.045],mat.dark,.004);}
      f.block('desk_crossrail',[side*.61,.64,0],[.035,.045,.55],mat.metal,.003);
    }
    f.block('desk_modesty',[0,.56,.27],[1.20,.26,.025],medical?mat.white:mat.darkwood,.003);
    f.block('desk_drawer',[-.52,.59,-.01],[.29,.22,.49],medical?mat.white:mat.darkwood,.008);
    f.block('desk_drawer_front',[-.52,.59,-.263],[.284,.20,.017],top,.005);handle(f,'desk_drawer_pull',-.52,.615,-.279,.11);
    // A tapered monitor body, real foot and neck; the display faces the chair.
    f.block('monitor_base',[.20,.784,.17],[.24,.018,.16],mat.dark,.008);
    f.block('monitor_stand',[.20,.858,.188],[.035,.15,.035],mat.metal,.004);
    f.block('monitor',[.20,1.02,.17],[.49,.31,.042],mat.dark,.010);
    f.block('monitor_screen',[.20,1.024,.147],[.446,.258,.004],mat.screen,.002,false);
    f.block('monitor_bottom_bezel',[.20,.877,.143],[.46,.012,.008],mat.dark,.002,false);
    f.cylinder('monitor_button',[.395,.882,.136],.003,.003,mat.trim,'z',false);
    f.pipe('monitor_cable',[[.2,.86,.20],[.18,.79,.25],[.34,.78,.28],[.49,.71,.28],[.53,.3,.26]],.004,mat.dark,false);
    f.block('keyboard',[.13,.782,-.12],[.40,.018,.14],mat.dark,.005,false);
    for(let row=0;row<4;row++)for(let col=0;col<11;col++){
      if(row===3&&col>2&&col<8)continue;
      f.block('keyboard_key',[-.043+col*.034,.794,-.165+row*.029],[.026,.006,.021],mat.trim,0,false);
    }
    f.block('keyboard_space',[.128,.794,-.078],[.162,.006,.021],mat.trim,0,false);
    const mouse=new THREE.SphereGeometry(1,12,8);mouse.scale(.030,.018,.044);f.part('mouse',mouse,[.48,.789,-.13],mat.dark,{collision:false});
    f.block('mouse_seam',[.48,.806,-.146],[.001,.002,.033],mat.trim,0,false);f.cylinder('mouse_wheel',[.48,.807,-.144],.005,.012,mat.metal,'x',false);
    // Loose papers, mugs and lamps are supplied by the room-dressing module.
  }

  function chair(x,z,rotation=0,clinic=false){
    const f=frame(x,z,rotation),cloth=clinic?mat.blue:mat.cloth;
    f.block('chair_shell',[0,.422,0],[.452,.035,.448],mat.dark,.016);
    f.part('chair_seat',soft(.46,.075,.46,.03,2),[0,.467,0],cloth);
    seam(f,'chair_seat_seam',.428,.426,.469,0,0,clinic?mat.trim:mat.dark);
    const back=round(.46,.50,.055,.024),p=back.attributes.position;
    for(let i=0;i<p.count;i++){const xx=p.getX(i),yy=p.getY(i);p.setX(i,xx*(.97-.05*(yy/.5+.5)));p.setZ(i,p.getZ(i)+.023*(1-(xx/.23)**2)+yy*.025);}
    back.computeVertexNormals();f.part('chair_back',back,[0,.775,.174],cloth);
    for(const side of [-1,1])f.pipe('chair_back_support',[[side*.15,.43,.17],[side*.15,.63,.184],[side*.15,.91,.195]],.012,mat.metal);
    if(clinic){
      for(const side of [-1,1])f.pipe('chair_frame',[[side*.175,.015,-.174],[side*.175,.42,-.17],[side*.175,.43,.17],[side*.175,.015,.174]],.013,mat.metal,true);
      for(const xx of [-.175,.175])for(const zz of [-.174,.174])f.block('chair_glide',[xx,.012,zz],[.031,.024,.035],mat.dark,.006,false);
    }else{
      f.cylinder('chair_post',[0,.265,0],.027,.30,mat.metal);f.cylinder('chair_lift_boot',[0,.19,0],.039,.18,mat.dark);
      for(let i=0;i<5;i++){
        const a=i*Math.PI*2/5,dx=Math.sin(a),dz=Math.cos(a);
        f.part('chair_spoke',round(.027,.025,.18,.006),[dx*.085,.078,dz*.085],mat.dark,{rotate:[0,a,0]});
        f.part('chair_castor',new THREE.CylinderGeometry(.023,.023,.033,8),[dx*.174,.034,dz*.174],mat.dark,{rotate:[Math.PI/2,0,a],collision:false});
      }
      f.pipe('chair_adjustment',[[.03,.39,-.03],[.14,.36,-.03],[.19,.36,-.03]],.008,mat.metal);f.block('chair_lever',[.192,.36,-.03],[.045,.016,.026],mat.dark,.005,false);
    }
  }

  function cabinet(x,z,w=1.2,height=1.8,rotation=0,kind='cupboard'){
    const f=frame(x,z,rotation),base=.055,front=-.204;
    f.block(kind,[0,height/2,0],[w,height,.408],mat.white,.008);
    f.block('cabinet_toe',[0,.038,-.022],[w-.08,.076,.34],mat.dark,.003);
    f.block('cabinet_front_reveal',[0,height/2,front-.004],[w-.025,height-.045,.014],mat.dark,.004,false);
    if(kind==='files'){
      const n=Math.max(2,Math.floor(height/.34)),h=(height-.10)/n;
      for(let i=0;i<n;i++){
        const y=base+h*(i+.5);f.block('file_drawer',[0,y,front-.011],[w-.035,h-.013,.018],mat.white,.004);
        f.block('file_pull_recess',[0,y+h*.16,front-.023],[Math.min(w*.50,.21),.045,.003],mat.dark,.004,false);
        f.block('file_pull_lip',[0,y+h*.16+.016,front-.025],[Math.min(w*.47,.19),.007,.005],mat.metal,.002,false);
        f.block('file_label_frame',[0,y-h*.19,front-.022],[.13,.037,.004],mat.metal,.002,false);f.block('file_label',[0,y-h*.19,front-.025],[.112,.025,.001],linen,0,false);
      }
    }else if(kind==='fridge'){
      const gap=height*.68;
      f.block('fridge_lower',[0,gap/2+.02,front-.011],[w-.035,gap-.022,.018],mat.white,.008);
      f.block('fridge_upper',[0,(gap+height)/2,front-.011],[w-.035,height-gap-.022,.018],mat.white,.008);
      for(const yy of [gap-.15,gap+.15])handle(f,'fridge_pull',-w*.32,yy,front-.021,.22,true);
      for(let i=0;i<5;i++)f.block('fridge_vent',[0,.057+i*.014,-.207],[w*.57,.005,.004],mat.dark,0,false);
      f.block('fridge_badge',[w*.24,height-.12,front-.022],[.08,.018,.003],mat.metal,.002,false);
    }else{
      const low=height<1.05;
      const panelTop=height-(low?.047:.028),panelBottom=.087;
      for(const side of [-1,1]){
        const cx=side*w*.249;f.block('cabinet_door',[cx,(panelTop+panelBottom)/2,front-.010],[w*.5-.023,panelTop-panelBottom,.018],mat.white,.004);
        const pullY=low?height-.15:height*.53,pullX=side*Math.min(w*.07,.09);
        f.block('cabinet_pull_recess',[pullX,pullY,front-.021],[.042,.18,.003],mat.trim,.004,false);
        handle(f,'cabinet_pull',pullX,pullY,front-.022,.14,true);
      }
      if(low)f.block('countertop',[0,height-.02,0],[w,.04,.42],ceramic,.008);
      else f.block('cabinet_crown',[0,height-.014,0],[w,.028,.42],mat.white,.005);
    }
  }

  function shelf(x,z,w=1.5,rotation=0,medical=false){
    const f=frame(x,z,rotation);
    for(const side of [-1,1]){
      f.block('shelf_upright',[side*(w/2-.025),1,0],[.035,2,.32],mat.metal,.003);
      for(let y=.28;y<1.84;y+=.14)f.block('shelf_adjustment_hole',[side*(w/2-.044),y,-.124],[.006,.008,.002],mat.dark,0,false);
    }
    f.pipe('shelf_brace',[[-w*.45,.2,.148],[0,1.03,.148],[w*.45,1.87,.148]],.006,mat.metal);
    f.pipe('shelf_brace',[[w*.45,.2,.15],[0,1.03,.15],[-w*.45,1.87,.15]],.006,mat.metal);
    for(const y of [.18,.62,1.06,1.50,1.92]){
      f.block('shelf',[0,y,0],[w,.035,.34],mat.white,.004);
      f.block('shelf_fold',[0,y-.014,-.154],[w-.035,.035,.012],mat.metal,0,false);
    }
    for(let row=0;row<3;row++)for(let i=0;i<5;i++){
      const xx=-w*.36+i*w*.18,base=.199+row*.44,bw=Math.min(.22,w*.13),height=medical?.17:.26;
      if(medical){
        f.block('medical_box',[xx,base+height/2,0],[bw,height,.24],i%3===0?mat.blue:linen,.004,false);
        f.block('medical_box_seal',[xx,base+height/2,-.121],[bw*.83,.025,.002],mat.white,0,false);
        f.block('medical_box_label',[xx,base+height*.72,-.122],[bw*.43,.035,.002],mat.trim,0,false);
      }else{
        const cover=i%3===0?mat.blue:mat.dark;
        f.block('binder_pages',[xx,base+height/2,0],[bw-.012,height-.014,.223],linen,0,false);
        for(const side of [-1,1])f.block('binder_cover',[xx+side*(bw/2-.002),base+height/2,0],[.004,height,.24],cover,0,false);
        f.block('binder_spine',[xx,base+height/2,-.119],[bw,.26,.008],cover,0,false);
        f.block('binder_label',[xx,base+height*.68,-.125],[bw*.66,.065,.002],linen,0,false);
        f.cylinder('binder_ring',[xx,base+.052,-.125],.014,.002,mat.metal,'z',false);f.cylinder('binder_hole',[xx,base+.052,-.127],.009,.003,mat.dark,'z',false);
      }
    }
  }

  function bed(x,z,medical=false,rotation=0){
    const f=frame(x,z,rotation),w=medical?.78:1.45,mw=medical?.74:1.42;
    f.block('bed_frame',[0,.35,0],[w,.16,1.95],medical?mat.metal:mat.darkwood,.016);
    for(const xx of [-.31,.31])for(const zz of [-.78,.78]){
      f.cylinder('bed_leg',[xx,.16,zz],.024,.32,mat.metal);
      if(medical)f.part('bed_wheel',new THREE.CylinderGeometry(.038,.038,.029,10),[xx,.043,zz],mat.dark,{rotate:[0,0,Math.PI/2],collision:false});
      else f.block('bed_foot',[xx,.015,zz],[.055,.03,.055],mat.dark,.004,false);
    }
    f.part('mattress',soft(mw,.18,1.90,.052,4),[0,.48,0],linen);
    seam(f,'mattress_piping',mw-.035,1.86,.467,0,0,mat.white);
    const bw=medical?.70:1.40,g=new THREE.PlaneGeometry(bw,1.35,18,20);g.rotateX(-Math.PI/2);const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const xx=p.getX(i),zz=p.getZ(i),edge=Math.max(0,(Math.abs(xx)/(bw/2)-.78)/.22),wrinkle=Math.sin(zz*34+xx*8)*.003+Math.sin(xx*39+zz*13)*.002;
      p.setY(i,.602-Math.pow(edge,1.6)*.17+wrinkle*(1-edge));
    }
    g.computeVertexNormals();f.part('blanket',g,[0,0,-.18],mat.cloth,{collision:false});
    f.block('blanket_fold',[0,.604,.425],[bw-.045,.018,.095],mat.cloth,.007,false);
    const pw=medical?.52:.65;f.part('pillow',soft(pw,.10,.38,.035,8),[medical?0:-.11,.61,.65],linen);
    seam(f,'pillow_seam',pw-.025,.356,.615,.65,medical?0:-.11,mat.white);
    if(!medical){
      f.block('bed_headboard',[0,.66,.937],[w,.48,.055],mat.darkwood,.009);
      f.block('headboard_inset',[0,.69,.902],[w-.14,.30,.028],mat.cloth,.013);
    }else{
      for(const zz of [-.925,.925])f.pipe('bed_rail',[[-.34,.37,zz],[-.34,.75,zz],[.34,.75,zz],[.34,.37,zz]],.016,mat.metal,true);
      f.cylinder('iv_pole',[.56,1.0,.6],.013,1.9,mat.metal);
      for(let i=0;i<4;i++){const a=i*Math.PI/2;f.part('iv_base',round(.025,.025,.30,.005),[.56,.065,.6],mat.dark,{rotate:[0,a,0]});}
      f.pipe('iv_hook',[[.56,1.84,.6],[.56,1.96,.6],[.65,1.96,.6],[.65,1.88,.6]],.008,mat.metal);
      f.block('iv_bag',[.56,1.69,.61],[.13,.24,.05],linen,.018,false);
      f.block('iv_bag_label',[.56,1.71,.582],[.087,.09,.002],mat.paper,.001,false);
      f.pipe('iv_line',[[.56,1.57,.60],[.54,1.37,.60],[.60,1.17,.62],[.47,.91,.62],[.35,.64,.55]],.0035,mat.white);
    }
  }

  function roundedRect(w,h,r){
    const s=new THREE.Shape(),x=-w/2,y=-h/2;
    s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s;
  }
  function basinGeometry(){
    const rings=[[.252,.158,.94],[.235,.14,.915],[.19,.106,.84],[.10,.061,.795],[.025,.025,.785]],segments=32,vertices=[],uv=[],index=[];
    for(let row=0;row<rings.length;row++){const [rx,rz,y]=rings[row];for(let i=0;i<=segments;i++){const a=i/segments*Math.PI*2;vertices.push(Math.cos(a)*rx,y,Math.sin(a)*rz);uv.push(i/segments,row/(rings.length-1));}}
    for(let row=0;row<rings.length-1;row++)for(let i=0;i<segments;i++){const a=row*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1;index.push(a,c,b,b,c,d);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
  }
  function sink(x,z,rotation=0){
    const f=frame(x,z,rotation);
    // Leave the counter cavity genuinely open: a solid cabinet top would cut
    // across the basin below its lip and turn it back into a flat rectangle.
    for(const side of [-1,1])f.block('sink_unit',[side*.364,.44,0],[.022,.88,.48],mat.white,.004);
    f.block('sink_unit_back',[0,.44,.229],[.706,.88,.022],mat.white,.003);
    f.block('sink_unit_base',[0,.035,0],[.706,.04,.44],mat.white,.003);
    f.block('sink_toe',[0,.045,-.015],[.67,.09,.40],mat.dark,.004);
    for(const side of [-1,1]){f.block('sink_door',[side*.181,.44,-.245],[.355,.74,.014],mat.white,.004);handle(f,'sink_pull',side*.065,.70,-.253,.11,true);}
    const outer=roundedRect(.78,.52,.055),inner=roundedRect(.51,.322,.055).getPoints(8).reverse(),hole=new THREE.Path(inner);outer.holes.push(hole);
    const rim=new THREE.ExtrudeGeometry(outer,{depth:.035,bevelEnabled:false,curveSegments:8});rim.rotateX(-Math.PI/2);f.part('sink_rim',rim,[0,.915,0],ceramic);
    f.part('basin',basinGeometry(),[0,0,0],ceramic,{collision:false});
    f.cylinder('sink_drain',[0,.787,0],.025,.003,mat.metal,'y',false);f.cylinder('sink_drain_hole',[0,.789,0],.012,.003,mat.dark,'y',false);
    f.cylinder('tap_base',[0,.96,.184],.035,.022,mat.metal,'y',false);
    f.pipe('tap',[[0,.965,.184],[0,1.10,.184],[0,1.122,.15],[0,1.122,.075],[0,1.095,.06]],.015,mat.metal,false);
    f.pipe('tap_lever',[[.023,1.035,.184],[.055,1.035,.184],[.085,1.075,.184]],.007,mat.metal);
    f.block('basin_overflow',[0,.912,.146],[.035,.009,.004],mat.dark,.002,false);
  }

  function sofa(x,z){
    const f=frame(x,z);
    for(const xx of [-.84,.84])for(const zz of [-.26,.26])f.block('sofa_foot',[xx,.095,zz],[.09,.19,.075],mat.darkwood,.009);
    f.block('sofa_base',[0,.35,0],[2,.42,.76],mat.cloth,.035);
    f.block('sofa_back',[0,.70,.30],[2,.52,.18],mat.cloth,.035);
    for(const side of [-1,1]){
      f.part('sofa_arm',soft(.18,.48,.78,.041,side),[side*.94,.52,0],mat.cloth);
      f.part('sofa_cushion',soft(.84,.13,.63,.032,side+3),[side*.45,.59,-.05],mat.cloth);
      seam(f,'sofa_cushion_piping',.806,.595,.595,-.05,side*.45,mat.dark);
      f.part('sofa_back_cushion',soft(.84,.42,.12,.035,side+4),[side*.45,.73,.261],mat.cloth,{rotate:[-.08,0,0]});
    }
    const pillow=soft(.32,.34,.105,.045,4);f.part('sofa_small_cushion',pillow,[-.66,.76,.09],linen,{rotate:[-.18,.12,-.20],collision:false});
    f.block('sofa_hem',[0,.185,-.382],[1.79,.007,.004],mat.dark,.001,false);
  }

  function table(x,z,w=1.4,d=.8,y=.72){
    const f=frame(x,z),top=.06;
    f.block('table_top',[0,y,0],[w,top,d],mat.wood,.012);
    for(const dx of [-w*.4,w*.4])for(const dz of [-d*.36,d*.36]){
      f.part('table_leg',new THREE.CylinderGeometry(.027,.020,y-.035,5),[dx,(y-.035)/2,dz],mat.darkwood);
      f.cylinder('table_glide',[dx,.008,dz],.022,.016,mat.dark,'y',false);
    }
    for(const side of [-1,1]){
      f.block('table_apron',[0,y-.07,side*d*.35],[w*.82,.09,.025],mat.darkwood,.003);
      f.block('table_apron',[side*w*.4,y-.07,0],[.025,.09,d*.70],mat.darkwood,.003);
    }
  }

  function leafGeometry(length,width){
    const vertices=[],uv=[],index=[],rows=9;
    // Two physical sides with opposing winding retain a thin folded silhouette
    // without changing a shared material to DoubleSide for the entire building.
    for(let side=0;side<2;side++)for(let row=0;row<=rows;row++){
      const t=row/rows,wide=Math.sin(Math.PI*t)**.72*width/2;
      for(let col=0;col<3;col++){const xx=(col-1)*wide;vertices.push(xx,t*length,Math.sin(t*Math.PI)*.025+Math.abs(xx)*.29+(side?-.0006:0));uv.push(col/2,t);}
    }
    for(let side=0;side<2;side++)for(let row=0;row<rows;row++)for(let col=0;col<2;col++){
      const a=side*(rows+1)*3+row*3+col,b=a+1,c=a+3,d=c+1;if(side)index.push(a,b,c,b,d,c);else index.push(a,c,b,b,c,d);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
  }
  function plant(x,z){
    const f=frame(x,z),profile=[[.13,0],[.151,.023],[.202,.39],[.218,.421],[.218,.46],[.184,.46],[.176,.418],[.112,.045],[0,.045]].map(([r,y])=>new THREE.Vector2(r,y));
    f.part('plant_pot',new THREE.LatheGeometry(profile,20),[0,0,0],ceramic);
    f.cylinder('plant_soil',[0,.432,0],.177,.014,mat.darkwood,'y',false);
    for(let i=0;i<10;i++){
      const a=i*2.399963,tier=i%3,length=.48+tier*.075,tilt=.24+(i%4)*.045;
      f.pipe('plant_stem',[[0,.435,0],[Math.sin(a)*.015,.55+tier*.06,Math.cos(a)*.015]],.0038,leafShade);
      f.part('plant_leaf',leafGeometry(length,.080+(i%2)*.018),[Math.sin(a)*.015,.50+tier*.04,Math.cos(a)*.015],i%3?leaf:leafShade,{rotate:[Math.cos(a)*tilt,a,-Math.sin(a)*tilt],collision:false});
    }
  }
  return {desk,chair,cabinet,shelf,bed,sink,sofa,table,plant};
}
