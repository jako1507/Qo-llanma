# Blender headless + MPFB2 (MakeHuman, CC0 assets): builds two rigged men and exports .glb for three.js.
#   /Applications/Blender.app/Contents/MacOS/Blender -b --python make_humans.py
import bpy, os, sys, traceback
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from bl_ext.user_default.mpfb.services.locationservice import LocationService
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
D = LocationService.get_user_data()
print("MPFB user data:", D)
def P(*a): return os.path.join(D, *a)
def build(name, race, age, skin, hair, brows, eye, weight=0.5, muscle=0.5):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m = TargetService.get_default_macro_info_dict()
    m["gender"] = 1.0; m["age"] = age; m["weight"] = weight; m["muscle"] = muscle; m["race"] = race
    base = HumanService.create_human(scale=0.1, macro_detail_dict=m)
    HumanService.add_builtin_rig(base, "default", import_weights=True)
    for kind, path in [("Eyes", P("eyes", "low-poly", "low-poly.mhclo")), ("Eyebrows", P("eyebrows", brows, brows + ".mhclo")), ("Eyelashes", P("eyelashes", "eyelashes01", "eyelashes01.mhclo")),
                       ("Teeth", P("teeth", "teeth_base", "teeth_base.mhclo")), ("Hair", P("hair", hair, hair + ".mhclo")),
                       ("Clothes", P("clothes", "male_casualsuit06", "male_casualsuit06.mhclo")), ("Clothes", P("clothes", "shoes04", "shoes04.mhclo"))]:
        try: HumanService.add_mhclo_asset(path, base, asset_type=kind, subdiv_levels=0, material_type="GAMEENGINE" if kind != "Eyes" else "PROCEDURAL_EYES")
        except Exception: 
            try: HumanService.add_mhclo_asset(path, base, asset_type=kind, subdiv_levels=0, material_type="MAKESKIN")
            except Exception: traceback.print_exc()
    try: HumanService.set_character_skin(P("skins", skin, skin + ".mhmat"), base, skin_type="GAMEENGINE")
    except Exception: traceback.print_exc()
    for o in bpy.data.objects:
        print("  obj", o.name, o.type, [mm.type for mm in o.modifiers], [s.material.name if s.material else None for s in o.material_slots])
        for mm in list(o.modifiers):
            if mm.type == 'SUBSURF': o.modifiers.remove(mm)
        if o.type == 'MESH' and any(s.material and 'body' in s.material.name for s in o.material_slots):   # rev8: one level of subdivision on the skin for smooth fingers and faces
            ss = o.modifiers.new('sub', 'SUBSURF'); ss.levels = 1; ss.render_levels = 1; ss.uv_smooth = 'PRESERVE_BOUNDARIES'
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), export_format='GLB', export_apply=True, export_skins=True, export_yup=True, export_animations=False, export_image_format='JPEG', export_jpeg_quality=88, export_morph=False)
    print("exported", name)
build("manA", {"asian": 0.0, "caucasian": 1.0, "african": 0.0}, 0.62, "middleage_caucasian_male", "short02", "eyebrow001", "brown", weight=0.55)
build("manB", {"asian": 0.0, "caucasian": 0.0, "african": 1.0}, 0.48, "young_african_male", "short01", "eyebrow001", "brown", weight=0.45, muscle=0.6)
