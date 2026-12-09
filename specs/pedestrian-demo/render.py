"""Bake the CC0 Sam character to four orthographic sprite directions."""
import math
import os
from pathlib import Path
import bpy
from mathutils import Vector

root = Path(os.environ['PED_SOURCE'])
out = Path(os.environ['PED_FRAMES'])
out.mkdir(parents=True, exist_ok=True)
preview = os.environ.get('PED_PREVIEW') == '1'
# The game axes have slopes +1/2 and -1/2. With a 45° yaw, that
# requires sin(elevation) = 1/2. Orthographic camera keeps Z vertical.
for clip, frames in [('walk', 60), ('idle', 180)]:
    if preview and clip == 'idle':
        break
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=str(root / f'{clip}.glb'))
    for name in ('Icosphere', 'Phone'):
        obj = bpy.data.objects.get(name)
        if obj:
            bpy.data.objects.remove(obj, do_unlink=True)
    for material, color, strength in [
        ('Sam | original top', (.55, .67, .76, 1), .84),
        ('Sam | original bottom', (.023, .041, .088, 1), .8),
        ('Sam | anatomical body.shoes01', (.16, .073, .028, 1), .68),
        ('Sam | anatomical body.short01', (.082, .039, .018, 1), .45),
    ]:
        nodes = bpy.data.materials[material].node_tree
        surface = next(n for n in nodes.nodes if n.type == 'BSDF_PRINCIPLED')
        base = surface.inputs['Base Color']
        if base.is_linked:
            original = base.links[0].from_socket
            mix = nodes.nodes.new('ShaderNodeMixRGB')
            mix.inputs[0].default_value = strength
            mix.inputs[2].default_value = color
            nodes.links.new(original, mix.inputs[1])
            nodes.links.new(mix.outputs[0], base)
        else:
            base.default_value = color
    def aim(obj, target):
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()
    for name, location, watts, size, color in [
        ('Sunlit softbox', (-3, -4, 6), 480, 4, (1, .91, .81)),
        ('Sky fill', (3, 0, 4), 335, 5, (.79, .88, 1)),
        ('Rim', (0, 4, 5), 420, 4, (1, .96, .88)),
    ]:
        lamp = bpy.data.lights.new(name, 'AREA')
        lamp.energy, lamp.size, lamp.color = watts, size, color
        obj = bpy.data.objects.new(name, lamp)
        scene.collection.objects.link(obj)
        obj.location = location
        aim(obj, (0, 0, .9))
    scene.world = bpy.data.worlds.new('Sky')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get('Background').inputs[0].default_value = (.36, .39, .43, 1)
    camera = bpy.data.objects.new('Dimetric camera', bpy.data.cameras.new('Dimetric camera'))
    scene.collection.objects.link(camera)
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 2.52
    scene.camera = camera
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12 if preview else 6
    scene.cycles.use_denoising = True
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 6
    scene.render.resolution_x = 192 if preview else 64
    scene.render.resolution_y = 288 if preview else 96
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'AgX'
    rig = next(o for o in scene.objects if o.type == 'ARMATURE')
    print('RIG', rig.name, len(rig.pose.bones), 'ACTION', [(a.name, tuple(a.frame_range)) for a in bpy.data.actions], flush=True)
    # Rotate the camera around the static world-space foot origin, keeping lighting fixed.
    for row, yaw in enumerate((-45, 45, 135, 225)):
        angle = math.radians(yaw)
        target = Vector((0, 0, .92))
        camera.location = target + Vector((math.cos(angle)*6, math.sin(angle)*6, 6/math.sqrt(3)))
        aim(camera, target)
        for i in ([0] if preview else range(frames)):
            scene.frame_set(i)
            scene.render.filepath = str(out / f'{clip}-{row}-{i:03}.png')
            bpy.ops.render.render(write_still=True)
        if not preview and row == 3:
            bpy.ops.wm.save_as_mainfile(filepath=str(root / f'{clip}.blend'), compress=True)
