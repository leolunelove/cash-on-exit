"""Convert pinned Microsoft Rocketbox art and retarget its licensed motions.
Usage: Blender -b --python build-people.py -- SOURCE_DIRECTORY OUTPUT_DIRECTORY
Sources are acquired and verified by download.py; all upstream art remains MIT.
"""
import bpy,sys,json,math,struct
from pathlib import Path
from mathutils import Vector,Quaternion
args=sys.argv[sys.argv.index('--')+1:];BASE=Path(args[0]).resolve();OUT=Path(args[1]).resolve();OUT.mkdir(parents=True,exist_ok=True)
models=json.loads((BASE/'prepared/models.json').read_text());catalog=json.loads((BASE/'sources.json').read_text())
MAP={'Bip01 Pelvis':'pelvis','Bip01 Spine':'spine_01','Bip01 Spine1':'spine_02','Bip01 Spine2':'spine_03','Bip01 Neck':'neck_01','Bip01 Head':'head'}
for side in ['L','R']:
 for source,target in [('Clavicle','clavicle'),('UpperArm','upperarm'),('Forearm','lowerarm'),('Hand','hand'),('Thigh','thigh'),('Calf','calf'),('Foot','foot'),('Toe0','toe')]:MAP['Bip01 '+side+' '+source]=target+'_'+side.lower()
 for digit,n in zip(['thumb','index','middle','ring','pinky'],range(5)):
  for segment,suffix in enumerate(['','1','2']):MAP['Bip01 '+side+' Finger'+str(n)+suffix]=digit+'_'+str(segment+1)+'_'+side.lower()
MORPHS={'AK_09_EyeBlinkLeft':'blink_left','AK_10_EyeBlinkRight':'blink_right','AK_01_BrowDownLeft':'brow_down_left','AK_02_BrowDownRight':'brow_down_right','AK_03_BrowInnerUp':'brow_up','AK_25_JawOpen':'jaw_open','AK_27_MouthClose':'mouth_close','AK_32_MouthFunnel':'mouth_funnel','AK_38_MouthPucker':'mouth_pucker','AK_44_MouthSmileLeft':'smile_left','AK_45_MouthSmileRight':'smile_right','AK_19_EyeSquintLeft':'squint_left','AK_20_EyeSquintRight':'squint_right','AK_50_NoseSneerLeft':'sneer_left','AK_51_NoseSneerRight':'sneer_right','AA_VI_01_PP':'viseme_p','AA_VI_02_FF':'viseme_f','AA_VI_10_aa':'viseme_a','AA_VI_11_E':'viseme_e','AA_VI_13_O':'viseme_o'}
def reset():bpy.ops.wm.read_factory_settings(use_empty=True)
def load_model(role):
 name=models[role]['source'];p=BASE/'source/Assets/Avatars/Adults'/name/'Export'/(name+'_facial.fbx')
 bpy.ops.import_scene.fbx(filepath=str(p),automatic_bone_orientation=False,use_anim=False)
 rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE');rig.name='CharacterRig';rig.animation_data_clear()
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
 for o in meshes:
  for poly in o.data.polygons:poly.use_smooth=True
  if o.data.shape_keys:
   for key in list(o.data.shape_keys.key_blocks)[1:]:
    if key.name not in MORPHS:o.shape_key_remove(key)
    else:key.name=MORPHS[key.name];key.value=0
 for m in list(bpy.data.materials):
  namehint=m.name.lower()
  files=' '.join(Path(n.image.filepath.replace(chr(92),'/')).name.lower() for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and n.image) if m.use_nodes else ''
  part='head' if 'head' in namehint or '_head_' in files else 'opacity' if 'opacity' in namehint or '_opacity_' in files else 'body'
  m.name={'head':'Face','body':'Fabric','opacity':'Hair'}[part];m.use_nodes=True;m.node_tree.nodes.clear();nodes=m.node_tree.nodes;links=m.node_tree.links
  bsdf=nodes.new('ShaderNodeBsdfPrincipled');output=nodes.new('ShaderNodeOutputMaterial');links.new(bsdf.outputs['BSDF'],output.inputs['Surface'])
  bsdf.inputs['Metallic'].default_value=0;bsdf.inputs['Roughness'].default_value=.72
  bsdf.inputs['Specular IOR Level'].default_value=.28 if part=='head' else .2
  def image(slot,file,noncolor=False):
   n=nodes.new('ShaderNodeTexImage');n.image=bpy.data.images.load(str(BASE/'prepared'/role/file),check_existing=True)
   if noncolor:n.image.colorspace_settings.name='Non-Color'
   return n
  base=image('color',part+('.png' if part=='opacity' else '.jpg'));links.new(base.outputs['Color'],bsdf.inputs['Base Color'])
  if part=='opacity':
   links.new(base.outputs['Alpha'],bsdf.inputs['Alpha']);m.surface_render_method='DITHERED';m.alpha_threshold=.42;m.use_backface_culling=False
  else:
   normal=image('normal',part+'-normal.jpg',True);normalmap=nodes.new('ShaderNodeNormalMap');normalmap.inputs['Strength'].default_value=.65 if part=='head' else .85;links.new(normal.outputs['Color'],normalmap.inputs['Color']);links.new(normalmap.outputs['Normal'],bsdf.inputs['Normal'])
   rough=image('rough',part+'-rough.jpg',True);links.new(rough.outputs['Color'],bsdf.inputs['Roughness']);m.use_backface_culling=True
 # Shared canonical names keep the separate motion bank compatible with every body.
 for bone in rig.data.bones:bone.name=MAP.get(bone.name,'face_'+bone.name.replace('Bip01 ','').replace(' ', '_'))
 return rig,meshes

def export(file,animations=False):
 bpy.ops.object.select_all(action='DESELECT')
 for o in bpy.context.scene.objects:
  if o.type in ['ARMATURE','MESH']:o.select_set(True)
 bpy.ops.export_scene.gltf(filepath=str(file),export_format='GLB',use_selection=True,export_animations=animations,export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_frame_range=False,export_morph=True,export_morph_normal=True,export_image_format='AUTO',export_yup=True,export_extras=True,export_skins=True)

for role in models:
 reset();rig,meshes=load_model(role);rig['character_role']=role;rig['source']='Microsoft Rocketbox / MIT';export(OUT/(role+'.glb'))
 print('MODEL_READY',role,flush=True)

reset();target,meshes=load_model('resident')
# Only the shared skeleton is needed in the motion bank.
for o in meshes:bpy.data.objects.remove(o,do_unlink=True)
target.animation_data_create();target.rotation_mode='QUATERNION'
base_pos=target.location.copy();base_rot=target.rotation_quaternion.copy();base_scale=target.scale.copy();target_world=target.matrix_world.copy();target_inv=target_world.inverted();world_rot_inv=target_world.to_quaternion().inverted()
body_names=set(MAP.values());ordered=[b.name for b in target.data.bones if b.name in body_names]
rest={b.name:((b.parent.matrix_local.inverted()@b.matrix_local) if b.parent else b.matrix_local).to_quaternion() for b in target.data.bones}
report=[]
for clip,short in catalog['clips'].items():
 previous=set(bpy.data.objects);group,fn=short.split('/');file=BASE/'source/Assets/Animations'/('all_animations_max_motextr_'+group)/(fn+'.max.fbx')
 bpy.ops.import_scene.fbx(filepath=str(file),automatic_bone_orientation=False)
 imported=[o for o in bpy.data.objects if o not in previous];source=next(o for o in imported if o.type=='ARMATURE')
 action=source.animation_data.action;start,end=map(int,action.frame_range);fps=bpy.context.scene.render.fps;bpy.context.scene.frame_set(start)
 first_z=source.matrix_world.translation.z;first_position=source.matrix_world.translation.copy()
 source_bones={MAP[n]:b for n,b in source.pose.bones.items() if n in MAP}
 baked=bpy.data.actions.new(clip);baked.use_fake_user=True;target.animation_data.action=baked
 for frame in range(start,end+1):
  bpy.context.scene.frame_set(frame);target.location=base_pos;target.rotation_quaternion=base_rot;target.scale=base_scale
  pose_rot={}
  for name in ordered:
   if name not in source_bones:continue
   p=target.pose.bones[name];src=source_bones[name]
   desired=world_rot_inv@(source.matrix_world@src.matrix).to_quaternion()
   parent=pose_rot.get(p.parent.name,Quaternion()) if p.parent else Quaternion()
   p.rotation_mode='QUATERNION';p.rotation_quaternion=rest[name].inverted()@parent.inverted()@desired;p.location=(0,0,0);p.scale=(1,1,1)
   pose_rot[name]=desired
   if name=='pelvis':
    bob=source.matrix_world.translation.z-first_z
    p.location=(target_world@p.bone.matrix_local).inverted().to_3x3()@Vector((0,0,bob))
    p.keyframe_insert('location',frame=frame-start)
   p.keyframe_insert('rotation_quaternion',frame=frame-start)
 target.animation_data.action=None
 track=target.animation_data.nla_tracks.new();track.name=clip;strip=track.strips.new(clip,0,baked);track.mute=True
 displacement=source.matrix_world.translation-first_position
 for o in imported:bpy.data.objects.remove(o,do_unlink=True)
 report.append({'name':clip,'frames':end-start+1,'fps':fps,'duration':(end-start)/fps,'speed':max(.2,(displacement.x**2+displacement.y**2)**.5/max(.01,(end-start)/fps))});print('MOTION_READY',clip,report[-1],flush=True)
# Muted tracks are explicitly exported in NLA_TRACKS mode; unmute for exporter discovery.
for t in target.animation_data.nla_tracks:t.mute=False
bpy.context.scene.render.fps=30;bpy.context.scene.frame_set(0)
export(OUT/'motion.glb',True)
# Preserve each actor's authored limb lengths. Only hip bob and joint rotations
# belong to the shared motion bank; constant translation/scale tracks do not.
path=OUT/'motion.glb';raw=path.read_bytes();size=struct.unpack_from('<I',raw,12)[0];gltf=json.loads(raw[20:20+size])
for animation in gltf['animations']:
 animation['channels']=[c for c in animation['channels'] if c['target']['path']=='rotation' or (c['target']['path']=='translation' and gltf['nodes'][c['target']['node']]['name']=='pelvis')]
encoded=json.dumps(gltf,separators=(',',':')).encode();encoded+=b' '*(-len(encoded)%4);tail=raw[20+size:]
path.write_bytes(struct.pack('<III',0x46546c67,2,20+len(encoded)+len(tail))+struct.pack('<II',len(encoded),0x4e4f534a)+encoded+tail)
(OUT/'motion-info.json').write_text(json.dumps(report,indent=2)+'\n')
print('ALL_READY',flush=True)
