"""Run with Blender in factory-startup background mode; use a temporary home for drop descriptors."""
import json
import os
from pathlib import Path
import runpy
import sys
import tempfile
import bpy

script = Path(sys.argv[sys.argv.index("--")+1]) if "--" in sys.argv else Path(__file__).resolve().parents[1] / "src/blender/openpolydex.py"
addon = runpy.run_path(str(script.resolve()))
bpy.ops.wm.read_factory_settings(use_empty=True)
addon['register']()
with tempfile.TemporaryDirectory() as tmp:
    os.environ["USERPROFILE"] = tmp
    os.environ["HOME"] = tmp
    store = Path(tmp) / ".openpolydex"
    cache = store / "cache"
    cache.mkdir(parents=True)
    model = Path(tmp) / "Panel.obj"
    model.write_text("o Panel\nv 0 0 0\nv 1 0 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 0 1\nf 1/1 2/2 3/3\n")
    maps = {}
    for role in ["color", "normalDX", "height", "orm"]:
        file = Path(tmp) / ("Panel_" + role + ".png")
        image = bpy.data.images.new(role, width=16, height=16)
        image.filepath_raw = str(file)
        image.file_format = "PNG"
        image.save()
        maps[role] = str(file)
    job = {"file":str(model), "type":"Model", "ext":"obj", "name":"Panel", "maps":dict(maps, source=str(model))}
    assert tuple(addon['model_size'](job)) == (1,0,1)
    sample = Path(tmp) / "mesh.gltf"
    sample.write_text(json.dumps({"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0,"scale":[2,3,4]}],
        "meshes":[{"primitives":[{"attributes":{"POSITION":0}}]}],"accessors":[{"min":[0,0,0],"max":[1,2,3]}]}))
    assert tuple(addon['model_size'](dict(ext='gltf',file=str(sample)))) == (2,12,6)
    descriptor = cache / "Panel.opdasset"
    descriptor.write_text(json.dumps(job))
    bpy.context.scene.cursor.location=(3,4,2)
    assert bpy.ops.openpolydex.drop(filepath=str(descriptor)) == {"FINISHED"}
    obj = next(o for o in bpy.context.scene.objects if o.type=="MESH")
    handle = bpy.context.active_object
    assert handle.type=='EMPTY' and handle.name=='Panel_Empty'
    assert obj.parent==handle and bpy.context.selected_objects==[handle]
    assert abs(handle.empty_display_size-0.5)<0.001
    assert tuple(round(v,3) for v in obj.matrix_world.translation)==(2.5,4.0,2.0)
    assert handle['openpolydex_source']==str(model)
    # Nested objects keep their original hierarchy when placed against a vertical surface.
    from mathutils import Matrix, Vector
    previous = set(bpy.data.objects)
    rig = bpy.data.objects.new('Rig',None)
    bpy.context.collection.objects.link(rig)
    rig.location = (2,3,4)
    mesh = obj.copy()
    bpy.context.collection.objects.link(mesh)
    mesh.parent = rig
    mesh.location = (1,1,2)
    pose = Matrix.Translation((9,8,7)) @ Matrix.Rotation(1.57079632679,4,'X')
    other = addon['place_models'](bpy.context,previous,pose,job)
    assert rig.parent==other and mesh.parent==rig and obj.parent==handle
    assert tuple(mesh.location)==(1,1,2)
    assert (mesh.matrix_world.translation-Vector((8.5,8,7))).length<0.001, mesh.matrix_world
    original=mesh.matrix_world.translation.copy()
    other.location.x+=3
    bpy.context.view_layer.update()
    assert (mesh.matrix_world.translation-original-Vector((3,0,0))).length<0.001
    assert bpy.context.selected_objects==[other]
    mat = obj.active_material
    assert mat
    shader = mat.node_tree.nodes["Principled BSDF"]
    for socket in ["Base Color", "Metallic", "Roughness", "Normal"]:
        assert shader.inputs[socket].is_linked, socket
    bpy.context.view_layer.objects.active = obj
    job.update(type="Material", file=maps["color"], ext="png", maps=maps)
    (store / "selected.json").write_text(json.dumps(job))
    assert bpy.ops.openpolydex.import_selected() == {"FINISHED"}
    assert obj.active_material != mat
    tree = obj.active_material.node_tree
    before = len(tree.nodes)
    addon['load_asset'](job, tree, (125,230))
    assert len(tree.nodes)>before and tree.nodes.active.type=='BSDF_PRINCIPLED'
    addon['load_asset'](dict(job,type='Image'),tree,(20,20))
    assert tree.nodes.active.type=='TEX_IMAGE' and tuple(tree.nodes.active.location)==(20,20)
    light = Path(tmp) / "test.hdr"
    image = bpy.data.images.new("Studio",width=64,height=32,float_buffer=True)
    image.filepath_raw = str(light)
    image.file_format = "HDR"
    image.save()
    addon["load_asset"]({"type":"HDRI","file":str(light),"ext":"hdr","name":"Test"})
    assert any(n.type=="TEX_ENVIRONMENT" and n.image.size[0]==64 for n in bpy.context.scene.world.node_tree.nodes)
    addon['unregister']()
print("Blender registration, drop operator, linked maps, material and environment passed")

