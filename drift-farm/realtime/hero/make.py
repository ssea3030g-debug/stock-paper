import bpy,sys,importlib,math
bpy.ops.wm.read_userpref(); bpy.ops.wm.read_homefile(use_empty=True,load_ui=False); print([a.module for a in bpy.context.preferences.addons if 'mpfb' in a.module])
import addon_utils; addon_utils.enable('bl_ext.user_default.mpfb',default_set=True)
H=importlib.import_module('bl_ext.user_default.mpfb.services.humanservice').HumanService
A='/tmp/mh/assets/'
d={"gender":1.0,"age":.52,"muscle":.62,"weight":.42,"proportions":.62,"height":.52,"cupsize":.5,"firmness":.5,"race":{"asian":.6,"caucasian":.4,"african":0.0}}
b=H.create_human(macro_detail_dict=d,scale=0.1); 
arm=H.add_builtin_rig(b,'game_engine'); print('rig',arm.name,[(x.name) for x in arm.data.bones])
print('H',max(v.co.z for v in b.data.vertices))
H.set_character_skin(A+'skins/young_asian_male/young_asian_male.mhmat',b,skin_type='GAMEENGINE')
for p,t in (('clothes/male_casualsuit01','Clothes'),('clothes/shoes01','Clothes'),('hair/short02','Hair'),('eyes/high-poly','Eyes'),('eyebrows/eyebrow001','Eyebrows'),('eyelashes/eyelashes01','Eyelashes')):
    import glob; f=glob.glob(A+p+'/*.mhclo')[0]; o=H.add_mhclo_asset(f,b,asset_type=t,subdiv_levels=0,material_type='MAKESKIN'); print(o.name,len(o.data.vertices),[m.name for m in o.modifiers],o.dimensions[:])
print([m.name+':'+m.type for m in b.modifiers],b.dimensions[:])
bpy.ops.wm.save_as_mainfile(filepath='/tmp/mh/h1.blend')
