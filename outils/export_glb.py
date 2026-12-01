import os
import bpy, sys
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('moteur_B_vr.blend'))
draco = sys.argv[-1] == 'draco'
kw = dict(filepath=os.path.abspath('../modeles/moteur_inducta.glb') if draco else 'moteur_inducta_sans_draco.glb', export_format='GLB',
          export_yup=True, export_apply=True, export_cameras=False, export_lights=False,
          export_extras=False, export_normals=True, export_texcoords=False, export_materials='EXPORT')
if draco:
    kw.update(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
              export_draco_position_quantization=14, export_draco_normal_quantization=10)
bpy.ops.export_scene.gltf(**kw)
