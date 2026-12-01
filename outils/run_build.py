import os
import sys, json
src = open('../../moteur_eclate/moteur_eclate.py', encoding='utf-8').read()
cut = src.index("# ---------------------------------------------------------------------------\n# 18. SOL")
part = src[:cut]
marker = 'print("  pièces construites en %.1f s" % (time.time() - T0))\n'
snap = marker + "\nmaj()\nASSEMBLE = {o.name: tuple(o.matrix_world.translation) for o in SCENE.objects if o.type=='MESH'}\n"
part = part.replace(marker, snap)
g = {'__name__': '__main__'}
exec(compile(part, 'moteur_eclate.py', 'exec'), g)
import bpy
SC = g['SCENE']; ASM = g['ASSEMBLE']
rows = []
for o in SC.objects:
    if o.type != 'MESH' or o.name.startswith('_'): continue
    a = ASM.get(o.name)
    e = tuple(o.matrix_world.translation)
    rows.append(dict(name=o.name, coll=o.users_collection[0].name, tris=sum(len(p.vertices)-2 for p in o.data.polygons),
        nom=o.get('nom',''), info=o.get('info',''), mats=[m.name for m in o.data.materials if m],
        asm=a, exp=e))
json.dump(rows, open('objets.json','w'), ensure_ascii=False, indent=1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('moteur_B_eclate.blend'))
print("N", len(rows), "tris", sum(r['tris'] for r in rows))
