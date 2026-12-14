"""Run in a disposable Blender UI session and temporary user resources."""
import bpy
import os
import sys
import json
import runpy
import traceback
from pathlib import Path

base = Path(os.environ["BLENDER_USER_RESOURCES"])
assert base.name.startswith("opd-btest-")
os.environ["USERPROFILE"] = str(base)
os.environ["HOME"] = str(base)
script = (Path(__file__).resolve().parents[1] / "src/blender/openpolydex.py")
bridge = runpy.run_path(str(script))
bridge["register"]()
bpy.context.preferences.view.show_splash = False
cache = base / ".openpolydex" / "cache"
cache.mkdir(parents=True)
descriptor = cache / "drop.opdasset"
descriptor.write_text('{"pending":true,"type":"Model","name":"DroppedPanel"}')
source = base / "test.obj"
source.write_text("o DroppedPanel\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n")
marker = Path(str(descriptor)+".request")
step = 0

win = None
def check():
    global step,win,area,region,x,y,mat
    try:
        if step == 0:
            win = bpy.context.window_manager.windows[0]
            area = next(a for a in win.screen.areas if a.type == 'VIEW_3D')
            region = next(r for r in area.regions if r.type == 'WINDOW')
            x,y = region.x+region.width//2,region.y+region.height//2
        def event(kind,value='PRESS',dx=0,shift=False):
            win.event_simulate(type=kind,value=value,x=x+dx,y=y,shift=shift)
        def start():
            with bpy.context.temp_override(window=win,area=area,region=region):
                assert bridge['OPD_FH_asset'].poll_drop(bpy.context)
                result = bpy.ops.openpolydex.drop("INVOKE_DEFAULT", filepath=str(descriptor))
                assert result == {'RUNNING_MODAL'}, result
        def snap(name):
            with bpy.context.temp_override(window=win,area=area,region=region):
                bpy.ops.screen.screenshot_area(filepath=str(base/(name+'.png')))
        if step==0:
            start()
            assert marker.exists()
            event('MOUSEMOVE','NOTHING',-300)
        if step==1:
            snap('model')
            event('LEFTMOUSE',dx=-300)
            event('LEFTMOUSE','RELEASE',-300)
        if step==2:
            assert not bpy.data.objects.get('DroppedPanel')
            assert bpy.data.objects['DroppedPanel_Empty'].type=='EMPTY'
            marker.unlink()
            descriptor.write_text(json.dumps(dict(type="Model",file=str(source),ext="obj",name="DroppedPanel")))
        if step==4:
            assert bpy.data.objects.get("DroppedPanel")
            root=bpy.data.objects['DroppedPanel_Empty']
            assert bpy.data.objects['DroppedPanel'].parent==root
            assert bpy.context.view_layer.objects.active==root
            assert root.select_get() and not bpy.data.objects['DroppedPanel'].select_get()
            mat = bpy.data.objects["Cube"].active_material
            image=bpy.data.images.new('paint',width=16,height=16)
            image.filepath_raw=str(base/'paint.png')
            image.file_format='PNG'
            image.save()
            descriptor.write_text(json.dumps(dict(type='Image',file=image.filepath_raw,ext='png',name='Paint',maps=dict(source=image.filepath_raw))))
            start()
            event('MOUSEMOVE','NOTHING')
        if step==5:
            snap('picker')
            event('ESC')
            event('ESC','RELEASE')
        if step==6:
            assert bpy.data.objects["Cube"].active_material == mat
            start()
            event('MOUSEMOVE','NOTHING')
        if step==7:
            event('LEFTMOUSE',shift=True)
            event('LEFTMOUSE','RELEASE')
        if step==8:
            assert bpy.data.objects["Cube"].active_material.name.startswith('Paint')
            event('LEFTMOUSE')
            event('LEFTMOUSE','RELEASE')
        if step==9:
            assert bpy.data.objects["Cube"].active_material.name.startswith('Paint.')
            descriptor.write_text(json.dumps(dict(type='Model',file=str(source),ext='obj',name='DroppedPanel')))
            start()
            event('MOUSEMOVE','NOTHING',-235)
        if step==10:
            event('RIGHTMOUSE')
            event('RIGHTMOUSE','RELEASE')
        if step==11:
            assert not bpy.data.objects.get('DroppedPanel.001')
            descriptor.write_text(json.dumps(dict(pending=True,type='Model',name='Pending')))
            start()
            event('LEFTMOUSE',dx=-220,shift=True)
            event('LEFTMOUSE','RELEASE',-220)
        if step==12:
            assert bpy.data.objects.get('Pending_Empty')
            event('LEFTMOUSE',dx=-120)
            event('LEFTMOUSE','RELEASE',-120)
        if step==13:
            assert bpy.data.objects.get('Pending_Empty.001')
            event('ESC')
            event('ESC','RELEASE')
        if step==14:
            assert not any(obj.name.startswith('Pending_Empty') for obj in bpy.data.objects)
            assert bpy.data.objects['DroppedPanel'].parent==bpy.data.objects['DroppedPanel_Empty']
            (base/"result.txt").write_text("PASS: model grouping, pending placement and cleanup, texture picking and cancellation")
            bpy.ops.wm.quit_blender()
            return None
        step += 1
        return 0.55
    except Exception:
        (base/"result.txt").write_text(traceback.format_exc())
        bpy.ops.wm.quit_blender()
        return None

bpy.app.timers.register(check, first_interval=1)
