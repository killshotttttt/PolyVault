bl_info = {"name": "PolyVault", "blender": (4, 2, 0), "category": "Import-Export"}
import bpy
import os
import json
import sys
import time
from mathutils import Vector, Matrix


def ensure_cast():
    # Reuse the installed Cast Support importer for rigs, weights and materials.
    # Factory-startup helper windows don't load Blender's user add-ons.
    if "cast" not in dir(bpy.ops.import_scene):
        import addon_utils
        addons = bpy.utils.user_resource("SCRIPTS", path="addons")
        temporary = addons and addons not in sys.path
        try:
            if temporary:
                sys.path.append(addons)
            if not addon_utils.enable("io_scene_cast", default_set=False):
                raise RuntimeError("Install Cast Support (io_scene_cast) in Blender to import .cast models.")
        finally:
            if temporary:
                sys.path.remove(addons)


def import_cast_model(path):
    ensure_cast()
    if 'FINISHED' not in bpy.ops.import_scene.cast(filepath=path, import_merge=False, import_reset=False):
        raise RuntimeError("CAST model import failed")


def import_cast_animation(path, target=None):
    context = bpy.context
    obj = target or context.active_object
    rig = None
    if obj and (target or obj.select_get()):
        rig = obj if obj.type == 'ARMATURE' else obj.find_armature()
        if not rig and obj.type == 'EMPTY':
            rigs = [child for child in obj.children_recursive if child.type == 'ARMATURE']
            if len(rigs) == 1:
                rig = rigs[0]
    if not rig:
        raise ValueError("Select a rigged character or its armature before importing a CAST animation.")
    if context.mode not in {'OBJECT', 'POSE'}:
        raise ValueError("Switch to Object or Pose mode to apply an animation.")
    ensure_cast()
    from io_scene_cast.cast import Cast, Animation
    names = {bone.name.lower() for bone in rig.data.bones}
    tracks = {curve.NodeName().lower() for root in Cast.load(path).Roots()
              for clip in root.ChildrenOfType(Animation) for curve in clip.Curves()}
    if not tracks:
        raise ValueError("This CAST file has no bone animation curves.")
    if names.isdisjoint(tracks):
        raise ValueError("No matching bones. Select a compatible armature for this clip.")
    if context.mode == 'POSE':
        bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    context.view_layer.objects.active = rig
    data = rig.animation_data_create()
    previous = data.action
    try:
        result = bpy.ops.import_scene.cast(filepath=path, import_merge=False, import_reset=True, import_time=False)
        if 'FINISHED' not in result or not data.action or data.action == previous or data.action.is_empty:
            raise RuntimeError("CAST animation import failed")
    except Exception:
        data.action = previous
        raise
    if previous:
        previous.use_fake_user = True
    return data.action


def load_asset(asset, tree=None, location=None, *, pose=None, handle=None, group=True):
    path = asset["file"]
    ext = asset["ext"]
    if asset["type"] == "Animation":
        return import_cast_animation(path)
    if asset["type"] == "Model":
        previous = set(bpy.data.objects)
        if ext == "cast":
            import_cast_model(path)
        elif ext == "vdb":
            if 'FINISHED' not in bpy.ops.object.volume_import(filepath=path):
                raise RuntimeError("OpenVDB import failed")
        elif ext == "blend":
            with bpy.data.libraries.load(path, link=False) as (src, dst):
                dst.objects = src.objects
            for obj in dst.objects:
                if obj:
                    bpy.context.collection.objects.link(obj)
        else:
            op = {"fbx": bpy.ops.import_scene.fbx, "obj": bpy.ops.wm.obj_import,
                  "stl": bpy.ops.wm.stl_import, "ply": bpy.ops.wm.ply_import,
                  "glb": bpy.ops.import_scene.gltf, "gltf": bpy.ops.import_scene.gltf}.get(ext, bpy.ops.wm.usd_import)
            if 'FINISHED' not in op(filepath=path):
                raise RuntimeError("Model import failed")
        if asset.get("maps", {}).get("color"):
            first = bpy.context.view_layer.objects.active
            maps = {k: v for k, v in asset["maps"].items() if k != "source"}
            try:
                for obj in set(bpy.data.objects) - previous:
                    if obj.type != "MESH" or obj.name not in bpy.context.view_layer.objects:
                        continue
                    if len(obj.material_slots) > 1:
                        continue
                    mat = obj.active_material
                    if mat and mat.use_nodes and any(n.type == "TEX_IMAGE" and n.image and n.image.has_data for n in mat.node_tree.nodes):
                        continue
                    bpy.context.view_layer.objects.active = obj
                    load_asset(dict(asset, type="Material", maps=maps))
            finally:
                bpy.context.view_layer.objects.active = first
        if group:
            if pose is None:
                pose = Matrix.Translation(bpy.context.scene.cursor.location)
            return place_models(bpy.context, previous, pose, asset, handle)
        return
    if asset["type"] == "HDRI":
        world = bpy.data.worlds.new(asset["name"])
        bpy.context.scene.world = world
        world.use_nodes = True
        env = world.node_tree.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(path)
        world.node_tree.links.new(env.outputs[0], world.node_tree.nodes["Background"].inputs[0])
        return
    if tree is None:
        obj = bpy.context.active_object
        if not obj or obj.type != "MESH":
            bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32)
            bpy.ops.object.shade_smooth()
            obj = bpy.context.object
        mat = bpy.data.materials.new(asset["name"])
        mat.use_nodes = True
        obj.active_material = mat
        tree = mat.node_tree
        shader = tree.nodes["Principled BSDF"]
    else:
        if asset["type"] == "Image":
            tex = tree.nodes.new("ShaderNodeTexImage")
            tex.image = bpy.data.images.load(path, check_existing=True)
            tex.location = location
            tree.nodes.active = tex
            return
        shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
        shader.location = location
        shader.label = asset["name"]
        tree.nodes.active = shader
    nodes = tree.nodes
    connect = tree.links.new
    def node(kind, x, y):
        n = nodes.new("ShaderNode" + kind)
        n.location = shader.location.x + x, shader.location.y + y
        return n
    maps = {}
    for i, (role, file) in enumerate(asset["maps"].items()):
        if role == "preview":
            continue
        tex = node("TexImage", -1500, 450 - i * 310)
        tex.image = bpy.data.images.load(file)
        tex.label = role
        if role not in ("source", "color", "emission"):
            tex.image.colorspace_settings.name = "Non-Color"
        maps[role] = tex.outputs[0]
    if "orm" in maps:
        sep = node("SeparateColor", -1150, -900)
        connect(maps["orm"], sep.inputs[0])
        for i, key in enumerate(("ao", "roughness", "metalness")):
            maps.setdefault(key, sep.outputs[i])
    if "ao" in maps and "color" in maps:
        mix = node("MixRGB", -670, 440)
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1
        connect(maps["color"], mix.inputs[1])
        connect(maps["ao"], mix.inputs[2])
        maps["color"] = mix.outputs[0]
    if "gloss" in maps and "roughness" not in maps:
        inv = node("Invert", -700, 100)
        connect(maps["gloss"], inv.inputs[1])
        maps["roughness"] = inv.outputs[0]
    for key, socket in {"color":"Base Color", "source":"Base Color", "roughness":"Roughness",
                        "metalness":"Metallic", "opacity":"Alpha", "emission":"Emission Color"}.items():
        if key in maps:
            connect(maps[key], shader.inputs[socket])
    if "emission" in maps:
        shader.inputs["Emission Strength"].default_value = 1
    normal = maps.get("normal")
    if normal is None and "normalDX" in maps:
        flip = node("MixRGB", -1040, -260)
        flip.blend_type = "DIFFERENCE"
        flip.inputs[0].default_value = 1
        flip.inputs[2].default_value = (0, 1, 0, 1)
        connect(maps["normalDX"], flip.inputs[1])
        normal = flip.outputs[0]
    if normal is not None:
        n = node("NormalMap", -770, -300)
        connect(normal, n.inputs["Color"])
        normal = n.outputs[0]
    if "height" in maps:
        bump = node("Bump", -480, -490)
        bump.inputs["Distance"].default_value = 0.04
        connect(maps["height"], bump.inputs["Height"])
        if normal is not None:
            connect(normal, bump.inputs["Normal"])
        normal = bump.outputs[0]
    if normal is not None:
        connect(normal, shader.inputs["Normal"])


class ImportSelected(bpy.types.Operator):
    bl_idname = "openpolydex.import_selected"
    bl_label = "Import from PolyVault"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        try:
            with open(os.path.join(os.path.expanduser("~"), ".openpolydex", "selected.json"), encoding="utf8") as f:
                load_asset(json.load(f))
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


def drop_target(context, mouse):
    from bpy_extras import view3d_utils
    args = context.region, context.region_data, mouse
    origin = view3d_utils.region_2d_to_origin_3d(*args)
    ray = view3d_utils.region_2d_to_vector_3d(*args)
    hit, point, normal, _, obj, _ = context.scene.ray_cast(context.evaluated_depsgraph_get(), origin, ray)
    if hit:
        if normal.dot(ray)>0:
            normal.negate()
        return point, obj.original, normal.to_track_quat('Z','Y').to_matrix().to_4x4()
    if context.space_data.overlay.show_floor and abs(ray.z) > 1e-5:
        distance = (context.scene.cursor.location.z - origin.z) / ray.z
        if distance >= 0:
            return origin + ray * distance, None, Matrix.Identity(4)
    return view3d_utils.region_2d_to_location_3d(*args, context.scene.cursor.location), None, Matrix.Identity(4)


def model_base(context, objects):
    """Measure geometry before placement, including evaluated collection instances."""
    deps = context.evaluated_depsgraph_get()
    low = [float('inf')]*3
    high = [float('-inf')]*3
    stack = [(obj, obj.matrix_world.copy(), ()) for obj in objects]
    while stack:
        obj, transform, path = stack.pop()
        evaluated = obj.evaluated_get(deps)
        if evaluated.type in {'MESH','CURVE','SURFACE','FONT','META','CURVES','POINTCLOUD','VOLUME'}:
            bounds = evaluated.bound_box
            if bounds and any(tuple(c) != (-1., -1., -1.) for c in bounds):
                for corner in bounds:
                    for axis,value in enumerate(transform @ Vector(corner)):
                        low[axis] = min(low[axis],value)
                        high[axis] = max(high[axis],value)
        collection = obj.instance_collection
        if obj.instance_type=='COLLECTION' and collection and collection not in path:
            origin = transform @ Matrix.Translation(-collection.instance_offset)
            for member in collection.all_objects:
                stack.append((member, origin @ member.matrix_world, path+(collection,)))
    if low[2] == float('inf'):
        return Vector((0,0,0))
    return Vector(((low[0]+high[0])/2,(low[1]+high[1])/2,low[2]))


def new_handle(context, name, pose):
    handle = bpy.data.objects.new(name + "_Empty", None)
    context.collection.objects.link(handle)
    handle.empty_display_type = 'PLAIN_AXES'
    handle.empty_display_size = 0.5
    handle.matrix_world = pose
    return handle


def place_models(context, previous, pose, asset, handle=None):
    context.view_layer.update()
    created = [obj for obj in context.view_layer.objects if obj not in previous]
    if not created:
        raise ValueError("This file contains no objects")
    base = model_base(context, created)
    span = max(max(obj.dimensions.x,obj.dimensions.y) for obj in created)
    if handle is None:
        handle = new_handle(context, asset['name'], pose)
    handle.empty_display_size = (span or 1.0)*0.5
    handle['openpolydex_source'] = asset['file']
    handle['openpolydex_asset'] = asset['name']
    # Move the complete hierarchy once. Preserve authored child transforms and rig parenting.
    for obj in created:
        if obj.parent is None:
            obj.parent = handle
            obj.matrix_parent_inverse = Matrix.Identity(4)
    handle.matrix_world = pose @ Matrix.Translation(-base)
    for obj in list(context.selected_objects):
        obj.select_set(False)
    handle.select_set(True)
    context.view_layer.objects.active = handle
    context.view_layer.update()
    return handle


def model_size(asset):
    # Read only bounds metadata. Never import objects into the scene for a preview.
    import itertools
    import struct
    from mathutils import Matrix, Quaternion
    path = asset.get("file")
    ext = asset.get("ext")
    if ext not in {"gltf", "glb", "obj"}:
        return None
    try:
        with open(path, "rb") as f:
            if ext == "obj":
                if os.path.getsize(path) > 2_000_000:
                    return None
                points = [tuple(map(float, line.split()[1:4])) for line in f if line.startswith(b"v ")]
            else:
                size = os.path.getsize(path)
                if ext == "glb":
                    f.seek(12)
                    size, tag = struct.unpack("<I4s", f.read(8))
                    if tag != b"JSON":
                        return None
                if size > 8_000_000:
                    return None
                data = json.loads(f.read(size))
                points = []
                roots = data["scenes"][data.get("scene", 0)]["nodes"]
                todo = [(i, Matrix.Identity(4)) for i in roots]
                visited = set()
                while todo:
                    i, parent = todo.pop()
                    if i in visited or len(visited) > 4096 or len(points)>65536:
                        return None
                    visited.add(i)
                    node = data["nodes"][i]
                    if "matrix" in node:
                        m = node["matrix"]
                        local = Matrix([m[j:j+4] for j in range(0,16,4)]).transposed()
                    else:
                        x,y,z,w = node.get("rotation", (0,0,0,1))
                        local = Matrix.LocRotScale(Vector(node.get("translation",(0,0,0))),
                            Quaternion((w,x,y,z)),Vector(node.get("scale",(1,1,1))))
                    matrix = parent @ local
                    todo.extend((child,matrix) for child in node.get("children",[]))
                    if "mesh" in node:
                        for prim in data["meshes"][node["mesh"]]["primitives"]:
                            acc = data["accessors"][prim["attributes"]["POSITION"]]
                            points.extend(matrix @ Vector(v) for v in itertools.product(*zip(acc["min"],acc["max"])))
        spans = [max(axis)-min(axis) for axis in zip(*points)]
        if len(spans)==3 and 0 < max(spans) < 1e7:
            return Vector((spans[0],spans[2],spans[1]))
    except (OSError, ValueError, TypeError, IndexError, KeyError, OverflowError, struct.error):
        pass
    return None


def guide_batches():
    import gpu
    from gpu_extras.batch import batch_for_shader
    from itertools import product
    shader = gpu.shader.from_builtin("SMOOTH_COLOR")
    def batch(vertices, colors):
        return batch_for_shader(shader, "LINES", {"pos":vertices,"color":colors})
    # Short brackets around the eight corners of a unit cube.
    verts = []
    for corner in product((0,1), repeat=3):
        for axis in range(3):
            end = list(corner)
            end[axis] = 0.79 if corner[axis] else 0.21
            verts.extend([corner, end])
    brackets = batch(verts, [(1.0,0.83,0.035,1.0)]*len(verts))
    vertices, colors = [], []
    for i in range(-24,25):
        for j in range(-24,24,3):
            for a,b in ((i,j),(i,j+3),(j,i),(j+3,i)):
                alpha = max(0,1-(a*a+b*b)/576)**1.6
                colors.append((0.88,0.91,1,alpha*(0.68 if i%5==0 else 0.32)))
                vertices.append((a/48,b/48,0))
    return shader,brackets,batch(vertices,colors)


def draw_guide(op):
    import gpu
    from mathutils import Matrix
    ctx = bpy.context
    if ctx.region != op.region or not op.inside:
        return
    if op.kind == 'Model':
        from bpy_extras.view3d_utils import region_2d_to_location_3d
        x,y = op.mouse
        other = region_2d_to_location_3d(ctx.region,ctx.region_data,(x+1,y),op.point)
        scale = max(1e-6,(other-op.point).length)
        size = op.dimensions or Vector((scale*112,)*3)
        size = Vector([max(v,scale*2) for v in size])
        matrix = op.pose @ Matrix.Translation((-size.x/2,-size.y/2,0)) @ Matrix.Diagonal((*size,1))
    elif op.target and op.target.type=='MESH':
        bb = op.target.bound_box
        lo,hi = Vector(bb[0]),Vector(bb[6])
        matrix = op.target.matrix_world @ Matrix.Translation(lo) @ Matrix.Diagonal((*(hi-lo),1))
    else:
        return
    if op.batches is None:
        op.batches = guide_batches()
    shader,brackets,grid = op.batches
    blend,depth,width = gpu.state.blend_get(),gpu.state.depth_test_get(),gpu.state.line_width_get()
    try:
        gpu.state.blend_set('ALPHA')
        gpu.state.depth_test_set('NONE')
        shader.bind()
        if op.kind == 'Model':
            with gpu.matrix.push_pop():
                gpu.matrix.multiply_matrix(op.pose @ Matrix.Scale(scale*205,4))
                gpu.state.line_width_set(1)
                grid.draw(shader)
        with gpu.matrix.push_pop():
            gpu.matrix.multiply_matrix(matrix)
            gpu.state.line_width_set(1.7)
            brackets.draw(shader)
    finally:
        gpu.state.line_width_set(width)
        gpu.state.blend_set(blend)
        gpu.state.depth_test_set(depth)


def draw_hint(op):
    import blf
    if bpy.context.region != op.region or not op.inside:
        return
    label = "Place model" if op.kind == 'Model' else (
        op.target.name if op.target and op.target.type == 'MESH' else "Pick a mesh")
    if op.asset.get("pending"):
        label += "  ·  Downloading…"
    blf.size(0,13)
    width = blf.dimensions(0,label)[0]
    x,y = op.mouse
    x = max(8,min(x+20,op.region.width-width-10))
    y = max(16,min(y-24,op.region.height-20))
    blf.enable(0,blf.SHADOW)
    try:
        blf.shadow(0,5,0,0,0,1)
        blf.shadow_offset(0,1,-1)
        blf.color(0,1,0.9,0.38,1)
        blf.position(0,x,y,0)
        blf.draw(0,label)
    finally:
        blf.disable(0,blf.SHADOW)


class ImportDrop(bpy.types.Operator):
    bl_idname = "openpolydex.drop"
    bl_label = "Drop PolyVault asset"
    bl_options = {"REGISTER", "UNDO"}

    filepath: bpy.props.StringProperty(subtype="FILE_PATH", options={"SKIP_SAVE", "HIDDEN"})
    _timer = None
    region = None
    batches = None
    dimensions = None
    target = None
    kind = None
    placed = 0
    inside = False

    def read_asset(self):
        root = os.path.realpath(os.path.expanduser("~/.openpolydex/cache"))
        path = os.path.realpath(self.filepath)
        if not os.path.samefile(os.path.dirname(path), root) or not path.endswith(".opdasset"):
            raise ValueError("Drag an asset directly from PolyVault")
        with open(path, encoding="utf8") as file:
            data = json.load(file)
        if data.get('error'):
            raise ValueError(data['error'])
        return data

    def move(self, context, event):
        x,y = event.mouse_x-self.region.x,event.mouse_y-self.region.y
        self.mouse = (x,y)
        self.inside = 0 <= x < self.region.width and 0 <= y < self.region.height
        if self.inside:
            self.point,self.target,rotation = drop_target(context,self.mouse)
            self.pose = Matrix.Translation(self.point) @ rotation
        context.area.tag_redraw()

    def start_guide(self,context):
        self.picking = True
        self.cursor = 'CROSSHAIR' if self.kind=='Model' else 'EYEDROPPER'
        context.window.cursor_modal_set(self.cursor)
        for callback,stage in ((draw_guide,'POST_VIEW'),(draw_hint,'POST_PIXEL')):
            self.handlers.append(bpy.types.SpaceView3D.draw_handler_add(callback,(self,),'WINDOW',stage))
        action = 'Place model' if self.kind=='Model' else 'Apply to mesh'
        context.workspace.status_text_set(action + '  ·  Click to confirm    Shift-click for multiple    Esc / RMB to finish')
        context.area.tag_redraw()

    def invoke(self, context, event):
        self.handlers = []
        self.picking = False
        self.waiting_click = False
        self.pending_models = []
        try:
            self.asset = self.read_asset()
            self.kind = self.asset.get('type')
            if context.area.type == 'NODE_EDITOR':
                self.tree = context.space_data.edit_tree
                self.location = context.region.view2d.region_to_view(event.mouse_region_x,event.mouse_region_y)
            elif context.region_data:
                self.region = context.region
                self.move(context,event)
            if self.asset.get('pending'):
                with open(self.filepath+'.request','x'):
                    pass
                self.started = time.monotonic()
                context.workspace.status_text_set("Downloading from PolyVault…  Esc to cancel import")
            else:
                self.dimensions = model_size(self.asset)
            if self.region and self.kind in ('Model','Image','Material'):
                self.start_guide(context)
            elif not self.asset.get('pending'):
                return self.execute(context)
            self.next_poll = 0
            self._timer = context.window_manager.event_timer_add(0.12,window=context.window)
            context.window_manager.modal_handler_add(self)
            return {'RUNNING_MODAL'}
        except Exception as exc:
            return self.finish(context,exc)

    def cancel(self,context):
        if self._timer:
            context.window_manager.event_timer_remove(self._timer)
            self._timer = None
        for handle in getattr(self,'handlers',[]):
            bpy.types.SpaceView3D.draw_handler_remove(handle,'WINDOW')
        self.handlers = []
        for handle, _ in getattr(self, 'pending_models', []):
            if not handle.children:
                bpy.data.objects.remove(handle, do_unlink=True)
        self.pending_models = []
        self.batches = None
        if getattr(self,'picking',False):
            context.window.cursor_modal_restore()
            self.picking = False
        context.workspace.status_text_set(None)
        if context.area:
            context.area.tag_redraw()

    def finish(self,context,error=None):
        self.cancel(context)
        if error:
            self.report({'ERROR'},str(error))
        return {'FINISHED'} if self.placed else {'CANCELLED'}

    def modal(self,context,event):
        try:
            if event.type in {'ESC','RIGHTMOUSE','RET','NUMPAD_ENTER'} and event.value=='PRESS':
                return self.finish(context)
            if self.region and (context.area is None or context.area.type!='VIEW_3D' or context.region!=self.region):
                return self.finish(context)
            if event.type=='TIMER' and time.monotonic()>=self.next_poll:
                self.next_poll = time.monotonic()+0.09
                if self.picking:
                    context.window.cursor_modal_set(self.cursor)
                if self.asset.get('pending'):
                    self.asset = self.read_asset()
                    if self.asset.get('pending'):
                        timeout = 15 if os.path.exists(self.filepath+'.request') else 1900
                        if time.monotonic()-self.started > timeout:
                            raise ValueError('PolyVault did not respond. Drag the card again.')
                    else:
                        self.kind = self.asset['type']
                        self.dimensions = model_size(self.asset)
                        if self.region and self.kind in ('Model','Image','Material'):
                            if not self.picking:
                                self.start_guide(context)
                            context.area.tag_redraw()
                            if self.pending_models:
                                while self.pending_models:
                                    handle, pose = self.pending_models[0]
                                    load_asset(self.asset, pose=pose, handle=handle)
                                    self.pending_models.pop(0)
                                    self.placed += 1
                                if self.waiting_click:
                                    return self.finish(context)
                            elif self.waiting_click:
                                return self.confirm(context,self.keep_placing)
                        else:
                            self.cancel(context)
                            return self.execute(context)
                return {'RUNNING_MODAL'}
            if not self.picking or self.waiting_click:
                return {'RUNNING_MODAL'}
            if event.type in {'MOUSEMOVE','INBETWEEN_MOUSEMOVE','LEFTMOUSE'}:
                if event.type=='INBETWEEN_MOUSEMOVE':
                    return {'RUNNING_MODAL'}
                self.move(context,event)
                if event.type=='LEFTMOUSE' and event.value=='PRESS' and self.inside:
                    if self.kind!='Model' and (not self.target or self.target.type!='MESH'):
                        self.report({'INFO'},'Click a mesh to apply the texture')
                    elif self.asset.get('pending'):
                        if self.kind == 'Model':
                            handle = new_handle(context, self.asset.get('name') or 'Model', self.pose)
                            self.pending_models.append((handle, self.pose.copy()))
                            if event.shift:
                                return {'RUNNING_MODAL'}
                        self.waiting_click = True
                        self.keep_placing = event.shift
                        context.workspace.status_text_set("Waiting for download…  Esc to cancel import")
                    else:
                        return self.confirm(context,event.shift)
                return {'RUNNING_MODAL'}
            if event.type in {'MIDDLEMOUSE','WHEELUPMOUSE','WHEELDOWNMOUSE','TRACKPADPAN','TRACKPADZOOM','TIMER'}:
                return {'PASS_THROUGH'}
            return {'RUNNING_MODAL'}
        except Exception as exc:
            return self.finish(context,exc)

    def confirm(self,context,repeat):
        self.apply(context,self.asset)
        self.placed += 1
        self.waiting_click = False
        if repeat:
            context.workspace.status_text_set("Click to confirm    Shift-click for multiple    Esc / RMB to finish")
            return {'RUNNING_MODAL'}
        return self.finish(context)

    def apply(self,context,asset):
        if not os.path.isfile(asset['file']):
            raise ValueError("Source missing. Rescan your PolyVault library.")
        if hasattr(self, 'tree'):
            if not self.tree or asset['type'] not in ('Material','Image'):
                raise ValueError('Drop textures into an active shader tree. Use the viewport for models and HDRIs.')
            load_asset(asset,self.tree,self.location)
        elif asset['type'] == 'Animation':
            hit = getattr(self, 'target', None)
            import_cast_animation(asset['file'], hit if hit and hit.find_armature() else None)
        elif hasattr(self,'pose') and asset['type']=='Model':
            load_asset(asset, pose=self.pose)
        else:
            if asset['type'] in ('Image','Material') and self.target and self.target.type=='MESH':
                context.view_layer.objects.active = self.target
            load_asset(asset)

    def execute(self, context):
        try:
            self.apply(context,self.asset if hasattr(self,'asset') else self.read_asset())
            return {'FINISHED'}
        except Exception as exc:
            self.report({'ERROR'},str(exc))
            return {'CANCELLED'}


class OPD_FH_asset(bpy.types.FileHandler):
    bl_idname = "OPD_FH_asset"
    bl_label = "PolyVault asset"
    bl_import_operator = "openpolydex.drop"
    bl_file_extensions = ".opdasset"

    @classmethod
    def poll_drop(cls, context):
        return bool(context.area and context.region and context.region.type == "WINDOW" and (
            (context.area.type == "VIEW_3D" and context.mode == "OBJECT") or
            (context.area.type == "NODE_EDITOR" and context.space_data.tree_type == "ShaderNodeTree")
        ))


def menu(self, context):
    self.layout.operator(ImportSelected.bl_idname)


def register():
    bpy.utils.register_class(ImportSelected)
    bpy.utils.register_class(ImportDrop)
    bpy.utils.register_class(OPD_FH_asset)
    bpy.types.TOPBAR_MT_file_import.append(menu)


def unregister():
    bpy.types.TOPBAR_MT_file_import.remove(menu)
    bpy.utils.unregister_class(OPD_FH_asset)
    bpy.utils.unregister_class(ImportDrop)
    bpy.utils.unregister_class(ImportSelected)


if __name__ == "__main__":
    if "--" in sys.argv:
        args = sys.argv[sys.argv.index("--")+1:]
        if args and args[0] == "--worker":
            for raw in sys.stdin:
                line = raw.strip()
                if not line:
                    continue
                try:
                    req = json.loads(line)
                    with open(req["job"], encoding="utf8") as f:
                        asset = json.load(f)
                    bpy.ops.wm.read_factory_settings(use_empty=True)
                    load_asset(asset, group=False)
                    bpy.ops.export_scene.gltf(filepath=req["out"], export_format="GLB")
                    sys.stdout.write("OPD_WORKER_RESULT:" + json.dumps({"ok": True}) + "\n")
                except Exception as exc:
                    sys.stdout.write("OPD_WORKER_RESULT:" + json.dumps({"error": str(exc)}) + "\n")
                sys.stdout.flush()
        else:
            with open(args[0], encoding="utf8") as f:
                asset = json.load(f)
            bpy.ops.wm.read_factory_settings(use_empty=True)
            load_asset(asset, group=len(args)==1)
            if len(args) > 1:
                bpy.ops.export_scene.gltf(filepath=args[1], export_format="GLB")
    else:
        register()
