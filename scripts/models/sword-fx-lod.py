"""xa60: distant copies of the same approved sword; keep original and PBR/UVs intact."""
import bpy, sys, json
from pathlib import Path
src, dest, budget = sys.argv[sys.argv.index('--')+1:]
budget=int(budget)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
for obj in meshes:
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    tri=obj.modifiers.new('xa60 triangulate','TRIANGULATE')
    bpy.ops.object.modifier_apply(modifier=tri.name)
    obj.select_set(False)
total=sum(len(o.data.polygons) for o in meshes)
for obj in meshes:
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    dec=obj.modifiers.new('xa60 distant instance LOD','DECIMATE')
    dec.ratio=min(1, budget/max(1,total)); dec.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=dec.name)
    obj.select_set(False)
bpy.ops.export_scene.gltf(filepath=dest,export_format='GLB',export_normals=True,export_tangents=True,export_materials='EXPORT')
result={'source':src,'output':dest,'originalTriangles':total,'lodTriangles':sum(len(o.data.polygons) for o in meshes),'budget':budget,'purpose':'Distant secondary swarm only; full lead sword unchanged'}
Path(dest+'.json').write_text(json.dumps(result,indent=2))
Path(dest+'.prompt.txt').write_text('Mechanical derivation, no AI generation.\nSource: '+src+'\nCommand: Blender --background --python scripts/models/sword-fx-lod.py -- '+src+' '+dest+' '+str(budget)+'\nKeep source geometry unchanged; retain UVs and PBR materials in a separate distant-instance LOD.\n')
print(json.dumps(result))
