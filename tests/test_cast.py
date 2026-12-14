"""Optional integration test with an installed Blender Cast Support add-on."""
import bpy
import runpy
import sys
from pathlib import Path

asset = Path(sys.argv[sys.argv.index("--")+1])
bridge = runpy.run_path(str((Path(__file__).resolve().parents[1] / "src/blender/openpolydex.py")))
bpy.ops.wm.read_factory_settings(use_empty=True)
root = bridge["load_asset"](dict(type="Model", ext="cast", file=str(asset), name=asset.stem))
objects = root.children_recursive
meshes = [o for o in objects if o.type == "MESH"]
assert meshes and bpy.context.active_object==root
print("CAST",len(meshes),"meshes",sum(len(o.data.polygons) for o in meshes),"faces",
      sum(o.type=="ARMATURE" for o in objects),"armatures",len(bpy.data.materials),"materials")

if len(sys.argv) > sys.argv.index("--")+2:
    clip = dict(type="Animation", ext="cast", file=sys.argv[-1])
    rig = next(o for o in objects if o.type == 'ARMATURE')
    previous = bpy.data.actions.new("Existing")
    rig.animation_data_create().action = previous
    root.select_set(False)
    try:
        bridge["load_asset"](clip)
        raise AssertionError("Expected missing selection error")
    except ValueError as exc:
        assert "Select" in str(exc)
    root.select_set(True)
    action = bridge["load_asset"](clip)
    assert action != previous and previous.use_fake_user and not action.is_empty
    print("CAST action",action.name,tuple(action.frame_range),bpy.context.scene.render.fps)

    scene = bpy.context.scene
    def pose(frame):
        scene.frame_set(frame)
        return [tuple(b.rotation_quaternion) for b in rig.pose.bones]
    assert pose(0) != pose(int(action.frame_range.y / 2))
    print("Pose changes confirmed")
