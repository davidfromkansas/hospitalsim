"""Build the original Atrium asset kit (metres, exported Y-up)."""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def material(name, rgb, metal=0, rough=.5, emission=0, alpha=1):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    linear = tuple(c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb)
    color = (*linear, 1)
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Emission Color"].default_value = color
    shader.inputs["Emission Strength"].default_value = emission
    shader.inputs["Alpha"].default_value = alpha
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    return m


snow = material("Warm white polymer", (.94, .94, .89), rough=.36)
frame = material("Slate anodised aluminium", (.24, .34, .36), .38, .31)
steel = material("Brushed stainless steel", (.64, .70, .70), .56, .30)
rubber = material("Graphite elastomer", (.13, .18, .19), rough=.72)
oak = material("Quarter-sawn pale oak", (.72, .55, .38), rough=.72)
paper = material("Matt linen", (.95, .93, .86), rough=.95)
sheets = material("Sage woven blanket", (.43, .65, .61), rough=.95)
sage = material("Sage appliance finish", (.29, .56, .51))
blue = material("Blue equipment finish", (.32, .44, .64))
gold = material("Amber equipment finish", (.74, .49, .27))
coral = material("Emergency release", (.68, .25, .20))
screen = material("Optically bonded dark display", (.08, .16, .20), .16, .31)
mint = material("Mint indicator", (.39, .88, .76), emission=.75)
warm = material("Warm-white diffuser", (1, .89, .66), emission=.36)
glass = material("Laminated smart glass", (.72, .89, .92), rough=.18, alpha=.23)
fluid = material("Saline", (.71, .87, .92), rough=.22, alpha=.66)


parts = []


def xyz(p):
    return (p[0], -p[2], p[1])


def finish(obj, m, bevel=0, smooth=False):
    obj.data.materials.append(m)
    if bevel:
        mod = obj.modifiers.new("Manufactured radii", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.affect = "EDGES"
        mod.harden_normals = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if smooth:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    if bevel:
        normals = obj.modifiers.new("Weighted bevel normals", "WEIGHTED_NORMAL")
        bpy.ops.object.modifier_apply(modifier=normals.name)
    parts.append(obj)
    return obj


def block(p, size, m, bevel=.025, tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(p))
    o = bpy.context.object
    o.scale = xyz(size)
    o.scale.y = abs(o.scale.y)
    o.rotation_euler.x = math.radians(tilt)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, m, bevel)


def ellipsoid(p, size, m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=9, radius=.5, location=xyz(p))
    o = bpy.context.object
    o.scale = (size[0], size[2], size[1])
    return finish(o, m, smooth=True)


def rod(a, b, r, m, sides=16, r2=None):
    u, v = Vector(xyz(a)), Vector(xyz(b))
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=r, radius2=r if r2 is None else r2,
                                   depth=(v-u).length, location=(u+v)/2)
    o = bpy.context.object
    o.rotation_euler = (v-u).to_track_quat("Z", "Y").to_euler()
    return finish(o, m, min(.009, r*.16))


def torus(p, radius, tube, m, axis="z"):
    rotations = {"x": (0, math.pi/2, 0), "y": (0, 0, 0), "z": (math.pi/2, 0, 0)}
    bpy.ops.mesh.primitive_torus_add(major_segments=32, minor_segments=8, location=xyz(p),
                                    major_radius=radius, minor_radius=tube, rotation=rotations[axis])
    return finish(bpy.context.object, m, smooth=True)


def link(points, r, m):
    for a, b in zip(points, points[1:]):
        rod(a, b, r, m, 12)
    for p in points[1:-1]:
        ellipsoid(p, (r*2, r*2, r*2), m)


def asset(name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.object
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    o.name = o.data.name = name
    parts.clear()


def caster(x, z, y=.118, r=.105):
    rod((x, y+r*.47, z), (x, y+r*.99, z), r*.38, steel)
    rod((x-r*.27, y, z), (x+r*.27, y, z), r, rubber)
    rod((x-r*.30, y, z), (x+r*.30, y, z), r*.59, steel)


def hospital_bed():
    for x in [-.38, .38]:
        for z in [-.79, .78]:
            caster(x, z)
        block((x,.267,0),(.138,.13,1.68), frame, .035)
    for z in [-.67,.67]:
        block((0,.266,z),(.79,.12,.20),frame)
    for s in [-1,1]:
        link([(-.29,.30,s*.50), (.21,.57,s*.20)],.042,steel)
        link([(.30,.30,s*.50), (-.21,.57,s*.20)],.042,frame)
    block((0,.558,0),(.73,.15,1.35),snow,.064)
    block((0,.664,-.27),(1.014,.12,1.41),steel,.042)
    block((0,.706,.63),(1.014,.11,.81),steel,.042,-6)
    block((0,.764,-.25),(.985,.15,1.40),paper,.065)
    block((0,.805,.62),(.985,.15,.81),paper,.065,-6)
    for s in [-1,1]:
        link([(s*.51,.715,-.05),(s*.51,1.01,-.05),(s*.51,1.10,.06),
              (s*.51,1.10,.76),(s*.51,1.01,.85),(s*.51,.76,.85)],.033,snow)
        block((s*.512,1.006,.40),(.055,.14,.66),snow,.022)
        block((s*.543,1.015,.24),(.022,.065,.16),screen,.008)
        block((s*.558,1.028,.23),(.013,.014,.10),mint,.003)
        block((0,.843,s*1.045),(1.03,.39,.12),snow,.049)
        block((0,.921,s*1.116),(.81,.12,.025),oak,.012)
        block((0,.938,s*1.129),(.38,.032,.01),frame,.006)
    asset("Bed")
    ellipsoid((0,.923,.682),(.78,.185,.44),paper)
    block((0,.864,-.361),(.997,.10,1.25),sheets,.041)
    block((0,.916,.228),(1.015,.065,.14),paper,.026)
    for x in [-.45,-.23,0,.23,.45]:
        block((x,.915,-.44),(.009,.007,1.00),sage,.002)
    for s in [-1,1]:
        block((s*.483,.83,-.36),(.052,.15,1.19),sheets,.021)
    asset("BedLinen")


def iv_pole():
    rod((0,.145,0),(0,1.99,0),.021,steel)
    rod((0,1.03,0),(0,1.64,0),.033,steel)
    for i in range(5):
        a=i*math.tau/5
        x,z=.29*math.cos(a),.29*math.sin(a)
        rod((0,.14,0),(x,.14,z),.025,frame)
        caster(x,z,.073,.055)
    rod((-.21,1.985,0),(.21,1.985,0),.019,steel)
    for x in [-.15,.15]:
        rod((x,1.983,0),(x,1.916,0),.013,steel)
    block((.15,1.77,0),(.125,.26,.071),fluid,.027)
    block((.15,1.78,.040),(.087,.077,.008),paper,.004)
    link([(.15,1.64,0),(.15,1.56,0),(.10,1.46,.05),(.02,1.41,.06),
          (-.09,1.43,.08),(-.125,1.49,.076)],.007,steel)
    block((0,1.30,.043),(.18,.23,.118),snow,.018)
    block((0,1.335,.106),(.12,.078,.016),screen,.010)
    asset("IVPole")


def monitor():
    for x in [-.20,.20]:
        for z in [-.15,.15]:
            caster(x,z,.075,.057)
    block((0,.14,0),(.50,.09,.36),frame)
    rod((0,.16,0),(0,1.57,0),.037,steel)
    block((0,1.54,0),(.63,.43,.16),snow,.040)
    block((0,1.555,.086),(.541,.331,.025),screen,.018)
    for x in [-.22,-.174,-.128,-.082]:
        ellipsoid((x,1.372,.089),(.026,.026,.014),sage)
    wave=[(-.24,1.56,.102),(-.186,1.56,.102),(-.162,1.607,.102),
          (-.125,1.516,.102),(-.093,1.643,.102),(-.066,1.554,.102),(.04,1.554,.102)]
    link(wave,.008,mint)
    for y,w in [(1.63,.09),(1.567,.12),(1.49,.068)]:
        block((.158,y,.103),(w,.020,.008),mint,.003)
    asset("Monitor")


def bedside_table():
    for x in [-.24,.24]:
        for z in [-.22,.22]:
            caster(x,z,.067,.053)
    block((0,.418,0),(.59,.65,.55),oak,.025)
    block((0,.784,0),(.665,.08,.628),snow,.026)
    for y in [.289,.532,.668]:
        block((0,y,.284),(.542,.095 if y>.4 else .26,.026),snow,.01)
        block((0,y+.007,.306),(.107,.018,.031),steel,.006)
    block((.156,.844,.14),(.18,.046,.13),sage,.007)
    rod((-.135,.828,-.12),(-.135,.944,-.12),.045,fluid)
    asset("BedsideTable")


def wheelchair():
    for s in [-1,1]:
        x=s*.36
        torus((x,.32,-.15),.267,.032,rubber,"x")
        torus((x+s*.038,.32,-.15),.228,.012,steel,"x")
        for a in range(8):
            t=a*math.tau/8
            rod((x,.32,-.15),(x,.32+.252*math.cos(t),-.15+.252*math.sin(t)),.007,steel)
        rod((x-s*.031,.32,-.15),(x+s*.029,.32,-.15),.042,steel)
        link([(s*.27,.16,.34),(s*.27,.46,.24),(s*.27,.49,-.25),
              (s*.27,.94,-.28),(s*.27,.98,-.39)],.021,steel)
        link([(s*.27,.47,.16),(s*.27,.237,.52),(s*.27,.143,.57)],.019,frame)
        block((s*.213,.146,.618),(.13,.026,.17),rubber,.013)
        block((s*.28,.702,.025),(.064,.063,.36),rubber,.018)
        caster(s*.28,.365,.085,.071)
    block((0,.50,-.04),(.52,.078,.45),screen,.026)
    block((0,.722,-.249),(.52,.415,.067),sheets,.028)
    asset("Wheelchair")


def operating_table():
    block((0,.114,0),(.86,.205,1.29),frame,.089)
    block((0,.392,0),(.56,.54,.66),steel,.071)
    block((0,.575,0),(.80,.22,.95),snow,.029)
    for z,l,tilt in [(-.63,.71,-3),(.068,.68,0),(.675,.52,8),(.99,.22,8)]:
        block((0,.738,z),(.73,.095,l),steel,.026,tilt)
        block((0,.83,z),(.68,.11,l-.018),screen,.038,tilt)
    for x in [-.412,.412]:
        rod((x,.75,-.78),(x,.75,.56),.024,steel)
        block((x,.767,-.26),(.16,.068,.34),sage,.018)
    asset("OperatingTable")


def surgical_lamp():
    rod((0,2.99,0),(0,3.38,0),.110,steel)
    rod((0,3.29,0),(0,3.36,0),.224,snow)
    for s in [-1,1]:
        z=s*.17
        link([(0,3.02,0),(.57*s,3.02,z),(1.05*s,2.77,z),
              (1.05*s,2.52,z)],.060,snow)
        for p in [(0,3.02,0),(.57*s,3.02,z),(1.05*s,2.77,z)]:
            ellipsoid(p,(.17,.17,.17),steel)
        x=1.05*s
        rod((x,2.37,z),(x,2.53,z),.375 if s<0 else .31,snow,32)
        rod((x,2.36,z),(x,2.38,z),.318 if s<0 else .257,steel,32)
        for i in range(7):
            t=i*math.tau/7
            u,v=x+.20*math.cos(t),z+.20*math.sin(t)
            rod((u,2.344,v),(u,2.365,v),.063,warm,12)
        rod((x,2.236,z),(x,2.375,z),.036,sage)
    asset("SurgicalLamp")


def surgical_robot():
    block((0,.136,0),(.94,.25,.82),snow,.106)
    rod((0,.25,0),(0,.49,0),.31,steel)
    rod((0,.48,0),(0,.62,0),.235,sage)
    for s in [-1,1]:
        z=s*.18
        points=[(0,.59,z),(.16,1.38,s*.46),(-.44,1.87,s*.42),
                (-.91,1.67,s*.27),(-1.16,1.47,s*.17)]
        for i,(a,b) in enumerate(zip(points,points[1:])):
            rod(a,b,[.123,.104,.074,.049][i],snow,16)
        for i,p in enumerate(points[:-1]):
            r=[.14,.151,.099,.06][i]
            ellipsoid(p,(2*r,2*r,2*r),steel)
        a,b=points[-1],(-1.27,1.21,s*.12)
        rod(a,b,.024,frame,10)
        for d in [-1,1]:
            rod(b,(-1.31+d*.018,1.155,s*.119),.010,steel,9)
    asset("SurgicalRobot")


def bore(p, inner, outer, depth, m):
    x,y,z=p
    vertices=[]
    faces=[]
    n=40
    for r,d in [(inner,-depth*.5),(outer,-depth*.5),(inner,depth*.5),(outer,depth*.5)]:
        vertices += [xyz((x+r*math.cos(a*math.tau/n),y+r*math.sin(a*math.tau/n),z+d)) for a in range(n)]
    for i in range(n):
        j=(i+1)%n
        faces.extend([(i,j,n+j,n+i),(2*n+i,3*n+i,3*n+j,2*n+j),
                      (i,2*n+i,2*n+j,j),(n+i,n+j,3*n+j,3*n+i)])
    mesh=bpy.data.meshes.new("Scanner bore")
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    o=bpy.data.objects.new("Scanner bore",mesh)
    bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active=o
    finish(o,m,.025,smooth=True)


def scanner(mri):
    d=1.39 if mri else .64
    a=.99 if mri else .91
    r=.374 if mri else .41
    block((0,.14,-.15),(2.03,.26,d+.11),frame,.074)
    bore((0,1.12,-.23),r,a,d,snow)
    bore((0,1.12,-.23),r-.019,r+.038,d*.96,steel)
    torus((0,1.12,-.235+d*.5),a-.10,.063,sage if mri else blue)
    torus((0,1.12,-.219+d*.5),r+.055,.021,mint)
    z=.73 if mri else .56
    block((0,.25,z+.37),(.66,.47,1.30),snow,.093)
    block((0,.496,z+.34),(.53,.12,1.24),steel,.035)
    block((0,.673,z+.33),(.64,.17,1.91),snow,.055)
    block((0,.768,z+.33),(.559,.077,1.74),blue,.037)
    ellipsoid((0,.814,z-.29),(.31,.074,.30),paper)
    for s in [-1,1]:
        za=-.21+d*.515
        block((s*.695,1.16,za),(.173,.264,.036),screen,.022)
        for x,y in [(0,0),(-.03,-.067),(.03,-.067)]:
            ellipsoid((x+s*.695,1.19+y,za+.025),(.039,.034,.018),mint)
    asset("MRI" if mri else "CT")


def nursing():
    block((0,.49,0),(3.85,.95,.73),oak,.061)
    block((0,.073,.016),(3.75,.132,.74),frame,.019)
    block((0,.965,.012),(3.96,.12,.859),snow,.047)
    block((0,.478,.367),(3.49,.616,.071),sage,.045)
    for i in range(28):
        block(((i-13.5)*.117,.453,.409),(.063,.55,.026),oak,.006)
    block((0,.85,.414),(3.34,.022,.014),warm,.005)
    for x in [-1.29,0,1.29]:
        block((x,1.037,-.11),(.25,.028,.17),steel,.010)
        block((x,1.159,-.158),(.06,.24,.07),steel,.013)
        block((x,1.303,-.147),(.43,.265,.051),frame,.018)
        block((x,1.302,-.179),(.38,.213,.016),screen,.011)
        for i in range(3):
            block((x-.095,1.24+i*.046,-.19),(.135,.015,.007),mint,.003)
        block((x,1.044,-.296),(.32,.026,.123),snow,.008)
    asset("NurseStation")


def robot(kind):
    m={"MedCourier":sage,"LinenAMR":gold,"SupplyAMR":blue,"CleaningRobot":sage}[kind]
    w,h,d={"MedCourier":(.62,.74,.75),"LinenAMR":(.68,.90,.87),
           "SupplyAMR":(.71,.64,.89),"CleaningRobot":(.72,.39,.77)}[kind]
    block((0,.157,0),(w,.192,d),rubber,.090)
    block((0,.247,0),(w+.022,.055,d+.014),frame,.023)
    if kind=="CleaningRobot":
        rod((0,.234,0),(0,h+.077,0),.365,snow,32)
        rod((0,h+.053,0),(0,h+.117,0),.33,m,32)
        for s in [-1,1]:
            x=s*.273
            rod((x,.041,.29),(x,.064,.29),.144,steel,24)
            for i in range(6):
                t=i*math.tau/6
                rod((x,.044,.29),(x+.17*math.cos(t),.038,.29+.17*math.sin(t)),.011,rubber,8)
    else:
        block((0,.245+h*.37,-.013),(w-.030,h*.69,d-.054),snow,.068)
        block((0,h+.034,-.015),(w-.044,.123,d-.057),m,.052)
        if kind=="MedCourier":
            block((0,.467,d*.496),(.491,.299,.039),frame,.026)
            block((0,.457,d*.519),(.411,.195,.013),screen,.006)
        if kind=="LinenAMR":
            for y in [.403,.65]:
                block((0,y,d*.493),(.46,.202,.024),steel,.019)
                block((0,y+.05,d*.509),(.215,.025,.029),m,.006)
        if kind=="SupplyAMR":
            for s in [-1,1]:
                block((s*.25,.449,d*.486),(.055,.27,.056),m,.012)
            block((0,.432,d*.489),(.366,.244,.039),frame,.021)
    for s in [-1,1]:
        for z in [-d*.283,d*.283]:
            caster(s*(w*.473),z,.103,.087)
        ellipsoid((s*.18,h+.119,-.17),(.12,.095,.12),screen)
        block((s*.16,.18,d*.503),(.165,.032,.014),mint,.011)
    front=d*.471
    block((0,h+.003,front),(.244,.092,.055),screen,.018)
    block((0,h+.008,front+.031),(.126,.025,.009),mint,.006)
    block((0,h+.105,-.06),(.078,.021,.075),coral,.008)
    asset(kind)
    if kind=="MedCourier":
        block((0,0,0),(.475,.243,.05),snow,.023)
        block((0,.077,.031),(.162,.022,.019),sage,.006)
        block((0,-.098,.031),(.297,.019,.017),mint,.004)
        asset("MedHatch")
        block((0,.019,0),(.26,.038,.24),steel,.014)
        block((0,.072,0),(.19,.092,.135),paper,.013)
        block((0,.124,.014),(.113,.01,.074),sage,.003)
        asset("MedTray")


def elevator():
    block((0,.049,0),(2.36,.098,1.38),steel,.020)
    block((0,.106,0),(2.25,.018,1.29),frame,.016)
    for x in [-1.13,1.13]:
        block((x,1.34,0),(.11,2.68,1.42),snow,.026)
        rod((x*.89,.945,-.47),(x*.89,.945,.47),.031,steel)
    for z in [-.66,.66]:
        block((0,2.56,z),(2.31,.23,.08),frame,.02)
        block((0,2.52,z-.051),(1.86,.041,.025),warm,.007)
    asset("Elevator")
    for x in [-.454,.454]:
        block((x,1.021,0),(.055,2.03,.055),frame,.009)
    for y in [.05,1.985]:
        block((0,y,0),(.944,.069,.054),steel,.01)
    block((0,1.016,0),(.89,1.899,.019),glass,.008)
    block((0,.682,0),(.896,.091,.031),snow,.007)
    block((0,1.119,.016),(.231,.037,.013),sage,.005)
    asset("SlidingDoor")


hospital_bed()
iv_pole()
monitor()
bedside_table()
wheelchair()
operating_table()
surgical_lamp()
surgical_robot()
scanner(True)
scanner(False)
nursing()
for model in ["MedCourier","LinenAMR","SupplyAMR","CleaningRobot"]:
    robot(model)
elevator()

output = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", export_yup=True,
                         export_animations=False, export_image_format="NONE")
