"""Period-specific anatomy, face projection and costume for the band.

Executed in the build-musicians.py context. Generated facial albedo is baked
into the body's native UVs and, via band-heads.py, into a dedicated head UV;
nothing is projected at runtime.
"""
import numpy as np
LIK=ROOT/'assets-src/band-likeness'
LANDMARKS=json.load(open(LIK/'landmarks.json'))
MEMBERS={'Bassist':('Mark Hoppus',0,3.9),'Guitarist':('Tom DeLonge',1,4.06),'Drummer':('Travis Barker',2,3.74)}
def clamp(x):return min(1,max(0,x))
def smooth(a,b,x):
 t=clamp((x-a)/(b-a));return t*t*(3-2*t)

def member_anatomy(role):
 out=[v.copy() for v in anatomy]
 for p in out:
  x,y,z=p;face=smooth(6.8,7.25,y)
  if role=='Bassist':
   jaw=math.exp(-((y-7.4)/.45)**2);p.x*=1+face*(.065+.065*jaw);p.y=8.15+(y-8.15)*(1-.035*face)
   p.z+=.07*face*math.exp(-((y-7.15)/.25)**2)
  elif role=='Guitarist':
   p.y=8.15+(y-8.15)*(1+.065*face);p.x*=1+.035*face
   p.z+=.085*face*math.exp(-((y-7.85)/.26)**2)*math.exp(-(x/.22)**2)
  else:
   p.x*=1-.12*face;p.z-=.07*face*math.exp(-((abs(x)-.45)/.2)**2)*math.exp(-((y-7.75)/.45)**2)
   p.z+=.08*face*math.exp(-((y-7.83)/.23)**2)*math.exp(-(x/.2)**2)
   if y<6.6:p.x*=.94
 return out

def skin_for_member(role,ob,rig):
 idx=MEMBERS[role][1];member=MEMBERS[role][0];lm=LANDMARKS['columns'][idx]
 heads,frame=head_uv(role,ob,rig)
 eyes=lm['eyes'];eye_px=sum(p[0] for p in eyes)/2;eye_py=sum(p[1] for p in eyes)/2
 e=rig.data.bones['eye.L'].tail_local;eyex=abs(e.x/S);eyey=e.z/S+foot;mouth=morphed[493].y
 sx=(eyes[1][0]-eyes[0][0])/(2*eyex);sy=(lm['mouthCenter'][1]-eye_py)/(eyey-mouth)
 faceuv=ob.data.uv_layers.new(name='FaceProjection');inkuv=ob.data.uv_layers.new(name='InkProjection')
 mask=ob.data.color_attributes.new(name='FaceMask',type='FLOAT_COLOR',domain='CORNER')
 ink=ob.data.color_attributes.new(name='InkMask',type='FLOAT_COLOR',domain='CORNER')
 for poly in ob.data.polygons:
  for li in poly.loop_indices:
   v=ob.data.vertices[ob.data.loops[li].vertex_index].co;x,y,z=v.x/S,v.z/S+foot,-v.y/S
   py=eye_py+(eyey-y)*sy
   if role=='Drummer':py=max(90,py) # Extend shaved scalp; never sample the atlas background above the head.
   faceuv.data[li].uv=((eye_px+x*sx)/LANDMARKS['width'],1-py/LANDMARKS['height'])
   weight=smooth(.65,1.2,z)*smooth(6.9,7.25,y)*(1-smooth(.8,1.13,abs(x)))
   if role=='Drummer':weight=max(weight,smooth(8.15,8.6,y)*(1-smooth(.72,1.05,abs(x))))
   mask.data[li].color=(weight,weight,weight,1)
   arm=smooth(1.8,2.45,abs(x))*(1-smooth(5.0,5.35,abs(x)))*smooth(1.8,2.4,y)
   neck=smooth(6.1,6.4,y)*(1-smooth(6.8,7.1,y))*(1-smooth(.45,.7,abs(x)))
   imask=max(arm,neck*.75) if role=='Drummer' else 0
   ink.data[li].color=(imask,imask,imask,1)
   inkuv.data[li].uv=(abs(x)*.42+z*.2,y*.31)
 m=bpy.data.materials.new(member+' skin bake');m.use_nodes=True;n=m.node_tree.nodes;n.clear();links=m.node_tree.links
 out=n.new('ShaderNodeOutputMaterial');em=n.new('ShaderNodeEmission');links.new(em.outputs[0],out.inputs['Surface'])
 base=n.new('ShaderNodeTexImage');base.image=bpy.data.images.load(str(SYSTEM/'skins/young_caucasian_male/young_lightskinned_male_diffuse.png'),check_existing=True)
 native=n.new('ShaderNodeUVMap');native.uv_map='UVMap';links.new(native.outputs[0],base.inputs['Vector'])
 tint=n.new('ShaderNodeMixRGB');tint.blend_type='MULTIPLY';tint.inputs[0].default_value=1;tint.inputs[2].default_value=native_tint(role);links.new(base.outputs['Color'],tint.inputs[1])
 face=n.new('ShaderNodeTexImage');face.image=bpy.data.images.load(str(LIK/'facial-atlas-v1.png'),check_existing=True);face.extension='EXTEND'
 uvface=n.new('ShaderNodeUVMap');uvface.uv_map='FaceProjection';links.new(uvface.outputs[0],face.inputs['Vector'])
 attribute=n.new('ShaderNodeVertexColor');attribute.layer_name='FaceMask';mix=n.new('ShaderNodeMixRGB');links.new(attribute.outputs['Color'],mix.inputs[0]);links.new(tint.outputs[0],mix.inputs[1]);links.new(face.outputs['Color'],mix.inputs[2])
 color=mix.outputs[0]
 tattoo=LIK/'tattoo-albedo-v1.png'
 if role=='Drummer' and tattoo.exists():
  tex=n.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(tattoo),check_existing=True);uvink=n.new('ShaderNodeUVMap');uvink.uv_map='InkProjection';links.new(uvink.outputs[0],tex.inputs['Vector'])
  masknode=n.new('ShaderNodeVertexColor');masknode.layer_name='InkMask';mixink=n.new('ShaderNodeMixRGB');links.new(masknode.outputs['Color'],mixink.inputs[0]);links.new(color,mixink.inputs[1]);links.new(tex.outputs['Color'],mixink.inputs[2]);color=mixink.outputs[0]
 links.new(color,em.inputs['Color']);ob.data.materials.clear();ob.data.materials.append(m)
 baked=bpy.data.images.new(member+' albedo',width=1024,height=1024,alpha=False);target=n.new('ShaderNodeTexImage');target.image=baked;n.active=target
 ob.data.uv_layers.active=ob.data.uv_layers['UVMap'];ob.data.uv_layers['UVMap'].active_render=True
 bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
 bpy.context.scene.render.engine='CYCLES';bpy.context.scene.cycles.samples=1;bpy.context.scene.render.bake.margin=12
 bpy.ops.object.bake(type='EMIT')
 path=LIK/'baked'/f'{role.lower()}-albedo.jpg';baked=save_jpeg(baked,path,90)
 albedo,rough,normal=bake_head(role,ob,rig,m,color,frame)
 final=material(member+' skin',path,rough=.7);ob.data.materials.clear();ob.data.materials.append(final);ob.data.materials.append(face_material(member,albedo,rough,normal))
 for poly in ob.data.polygons:poly.material_index=1 if poly.index in heads else 0
 ob.data.uv_layers.remove(ob.data.uv_layers['FaceProjection']);ob.data.uv_layers.remove(ob.data.uv_layers['InkProjection']);ob.data.color_attributes.remove(ob.data.color_attributes['FaceMask']);ob.data.color_attributes.remove(ob.data.color_attributes['InkMask'])
 ob.data.uv_layers.active=ob.data.uv_layers['UVMap']
 ob.select_set(False)

def style_garment(role,ob):
 if ob.name.startswith('male_elegantsuit'):
  # Keep the source UV's collar, seams and buttons; recolor the woven cloth
  # with a baked material instead of assigning whole faces across UV islands.
  m=bpy.data.materials.new(MEMBERS[role][0]+' costume bake');m.use_nodes=True;n=m.node_tree.nodes;n.clear();links=m.node_tree.links
  out=n.new('ShaderNodeOutputMaterial');em=n.new('ShaderNodeEmission');links.new(em.outputs[0],out.inputs['Surface'])
  tex=n.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(SYSTEM/'clothes/male_elegantsuit01/male_elegantsuit01_diffuse.png'),check_existing=True)
  hsv=n.new('ShaderNodeHueSaturation');links.new(tex.outputs['Color'],hsv.inputs['Color'])
  if role=='Bassist':
   hsv.inputs['Saturation'].default_value=0
   gamma=n.new('ShaderNodeGamma');gamma.inputs[1].default_value=.65;links.new(hsv.outputs[0],gamma.inputs[0]);color=gamma.outputs[0]
   sep=n.new('ShaderNodeSeparateColor');links.new(tex.outputs['Color'],sep.inputs['Color'])
   diff=n.new('ShaderNodeMath');diff.operation='SUBTRACT';links.new(sep.outputs['Blue'],diff.inputs[0]);links.new(sep.outputs['Red'],diff.inputs[1])
   threshold=n.new('ShaderNodeMath');threshold.operation='GREATER_THAN';links.new(diff.outputs[0],threshold.inputs[0]);threshold.inputs[1].default_value=.005
   tie=n.new('ShaderNodeMixRGB');links.new(threshold.outputs[0],tie.inputs[0]);links.new(color,tie.inputs[1]);tie.inputs[2].default_value=(.009,.012,.011,1);color=tie.outputs[0]
   uvnode=n.new('ShaderNodeTexCoord');uvsep=n.new('ShaderNodeSeparateXYZ');links.new(uvnode.outputs['UV'],uvsep.inputs[0])
   def mathnode(op,a,b):
    node=n.new('ShaderNodeMath');node.operation=op
    for i,value in enumerate([a,b]):
     if isinstance(value,(float,int)):node.inputs[i].default_value=value
     else:links.new(value,node.inputs[i])
    return node.outputs[0]
   diagonal=mathnode('MULTIPLY',mathnode('SUBTRACT',uvsep.outputs['Y'],.818),.26)
   low=mathnode('GREATER_THAN',uvsep.outputs['X'],mathnode('ADD',diagonal,.359));high=mathnode('LESS_THAN',uvsep.outputs['X'],mathnode('ADD',diagonal,.389))
   lowy=mathnode('GREATER_THAN',uvsep.outputs['Y'],.818);highy=mathnode('LESS_THAN',uvsep.outputs['Y'],.929)
   inside=mathnode('MULTIPLY',mathnode('MULTIPLY',low,high),mathnode('MULTIPLY',lowy,highy))
   dark=n.new('ShaderNodeMixRGB');links.new(inside,dark.inputs[0]);links.new(color,dark.inputs[1]);dark.inputs[2].default_value=(.009,.012,.011,1);color=dark.outputs[0]
  else:
   hsv.inputs['Hue'].default_value=.84;hsv.inputs['Saturation'].default_value=1.15;color=hsv.outputs[0]
  links.new(color,em.inputs['Color']);ob.data.materials.clear();ob.data.materials.append(m)
  baked=bpy.data.images.new(MEMBERS[role][0]+' costume',width=1536,height=1536,alpha=False);target=n.new('ShaderNodeTexImage');target.image=baked;n.active=target
  bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
  bpy.context.scene.render.engine='CYCLES';bpy.context.scene.cycles.samples=1;bpy.context.scene.render.bake.margin=12;bpy.ops.object.bake(type='EMIT')
  path=LIK/'baked'/f'{role.lower()}-costume.jpg';baked=save_jpeg(baked,path,90)
  ob.data.materials.clear();ob.data.materials.append(material(MEMBERS[role][0]+' suit',path,rough=.91));ob.select_set(False)
 elif ob.name.startswith('male_casualsuit'):
  # One worn cotton-and-denim sheet: MakeHuman's occlusion and cloth detail under our colours.
  ob.data.materials.clear();ob.data.materials.append(material('Travis T-shirt and trousers',casual_albedo(),rough=.94))

def rigid_mesh(name,verts,faces,mat,rig,bone='head'):
 geo=bpy.data.meshes.new(name);geo.from_pydata(verts,[],faces);geo.update();o=bpy.data.objects.new(name,geo);bpy.context.collection.objects.link(o);o.parent=rig;o.data.materials.append(mat)
 vg=o.vertex_groups.new(name=bone);vg.add(list(range(len(verts))),1,'REPLACE');mod=o.modifiers.new('Follow performer','ARMATURE');mod.object=rig
 for p in geo.polygons:p.use_smooth=True
 return o

def casual_albedo():
 """White T-shirt and black trousers painted over MakeHuman's own occlusion and weave."""
 folder=SYSTEM/'clothes/male_casualsuit04';path=LIK/'baked'/'drummer-costume.jpg'
 def load(name,size=1024):
  im=bpy.data.images.load(str(folder/name),check_existing=False);im.scale(size,size);a=np.empty(size*size*4,np.float32);im.pixels.foreach_get(a);bpy.data.images.remove(im);return a.reshape(size,size,4)[:,:,:3]
 dif=load('male_casualsuit04_diffuse.png');ao=load('male_casualsuit04_ao.png').mean(2);lum=dif.mean(2);n=lum.shape[0];v=(np.arange(n)[:,None]+.5)/n
 blur=lambda a,k:sum(np.roll(np.roll(a,i,0),j,1) for i in range(-k,k+1) for j in range(-k,k+1))/(2*k+1)**2
 weave=lum-blur(lum,3);weave[(v[:,0]>.74)&(v[:,0]<.93),int(n*.47):int(n*.65)]=0 # plain cotton where the source sheet has a printed emblem
 shirt=v>.60 # the shirt fills the top of the sheet, the trousers the rest
 tee=np.array([.86,.845,.80])*(1-.55*(1-ao))[...,None]*(1+np.clip(weave,-.05,.05)*.35)[...,None]
 # Collar, sleeve and hem seams come from the source sheet's trim, as a faint shadow.
 trim=(dif[:,:,0]>dif[:,:,2]+.12)|((dif[:,:,2]>dif[:,:,0]+.38)&(dif[:,:,0]<.12));trim[(v[:,0]>.74)&(v[:,0]<.93),int(n*.47):int(n*.65)]=False;tee*=(1-.07*blur(trim.astype(np.float32),2))[...,None]
 denim=np.clip(.030+.085*(lum-.35),.012,.075)[...,None]*np.array([.92,1,1.02])*(1-.5*(1-ao))[...,None]
 out=np.where(shirt[...,None],tee,denim);img=bpy.data.images.new('Travis Barker costume',width=n,height=n,alpha=False)
 img.pixels.foreach_set(np.concatenate([np.clip(out,0,1),np.ones((n,n,1))],2).astype(np.float32).ravel());save_jpeg(img,path,90);return path

def cloth_folds(role,ob,rig,size=1024):
 """Bake soft folds into a tangent normal map: rings where elbows, knees and ankles
 bend, pulls from the armpits and the crotch, slack cloth at the waist."""
 me=ob.data;mask=me.color_attributes.new(name='Folds',type='FLOAT_COLOR',domain='CORNER');b=rig.data.bones
 near=lambda p,c,r:math.exp(-((p-c).length/r)**2)
 joints=[(b['lowerarm01.'+s].head_local,.24) for s in 'LR']+[(b['lowerleg01.'+s].head_local,.30) for s in 'LR']
 ankles=[(b['foot.'+s].head_local+Vector((0,0,.22)),.30) for s in 'LR'];pits=[(b['upperarm02.'+s].head_local+Vector((0,0,-.22)),.26) for s in 'LR'];hips=[(b['upperleg02.'+s].head_local,.28) for s in 'LR'];waist=b['spine04'].head_local
 for poly in me.polygons:
  for li in poly.loop_indices:
   p=me.vertices[me.loops[li].vertex_index].co
   mask.data[li].color=(clamp(sum(near(p,c,r) for c,r in joints)),clamp(sum(near(p,c,r) for c,r in ankles)),clamp(sum(near(p,c,r) for c,r in pits+hips)),clamp(math.exp(-((p.z-waist.z)/.32)**2)))
 m=bpy.data.materials.new(MEMBERS[role][0]+' fold bake');m.use_nodes=True;nt=m.node_tree;links=nt.links;bend,ankle,pull,slack=_attr(nt,'Folds')
 def noise(scale,stretch,detail=2,distortion=.6):
  tc=nt.nodes.new('ShaderNodeTexCoord');mp=nt.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=stretch;links.new(tc.outputs['Object'],mp.inputs['Vector'])
  n=nt.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=detail;n.inputs['Distortion'].default_value=distortion;links.new(mp.outputs[0],n.inputs['Vector']);return n.outputs['Fac']
 ridge=lambda f:_math(nt,'SUBTRACT',1,_math(nt,'ABSOLUTE',_math(nt,'MULTIPLY',_math(nt,'SUBTRACT',f,.5),3.2)),True)
 rings=ridge(noise(3.0,(.8,.8,2.6)));tight=ridge(noise(3.6,(.7,.7,3.4)));drape=ridge(noise(2.2,(1.9,1.9,.75),2,1.2));broad=noise(2.4,(1,1,.8),1,.4);weave=noise(120,(1,1,1),2,0)
 h=_math(nt,'MULTIPLY',rings,_math(nt,'MULTIPLY',bend,.95));h=_math(nt,'ADD',h,_math(nt,'MULTIPLY',tight,_math(nt,'MULTIPLY',ankle,1.0)));h=_math(nt,'ADD',h,_math(nt,'MULTIPLY',drape,_math(nt,'ADD',_math(nt,'MULTIPLY',pull,.75),_math(nt,'MULTIPLY',slack,.42 if role=='Drummer' else .20))))
 h=_math(nt,'ADD',h,_math(nt,'MULTIPLY',broad,.40));h=_math(nt,'ADD',h,_math(nt,'MULTIPLY',weave,.012))
 bs=nt.nodes.get('Principled BSDF');bp=nt.nodes.new('ShaderNodeBump');bp.inputs['Strength'].default_value=1;bp.inputs['Distance'].default_value=.030;links.new(h,bp.inputs['Height']);links.new(bp.outputs['Normal'],bs.inputs['Normal'])
 keep=ob.data.materials[0];ob.data.materials.clear();ob.data.materials.append(m);me.uv_layers.active=me.uv_layers['UVMap']
 img=bake_image(MEMBERS[role][0]+' folds',size);img.colorspace_settings.name='Non-Color';run_bake(ob,img,'NORMAL',8);img=save_jpeg(img,LIK/'baked'/f'{role.lower()}-costume-normal.jpg',90);img.colorspace_settings.name='Non-Color'
 ob.data.materials.clear();ob.data.materials.append(keep);me.color_attributes.remove(me.color_attributes['Folds']);bpy.data.materials.remove(m)
 nt=keep.node_tree;t=nt.nodes.new('ShaderNodeTexImage');t.image=img;nm=nt.nodes.new('ShaderNodeNormalMap');nt.links.new(t.outputs['Color'],nm.inputs['Color']);nt.links.new(nm.outputs['Normal'],nt.nodes.get('Principled BSDF').inputs['Normal'])

def tuck_under(body,garment):
 """Sink the body a little below a garment, so bent joints never push skin through cloth."""
 from mathutils.kdtree import KDTree
 me=garment.data;bvh=BVHTree.FromPolygons([v.co for v in me.vertices],[tuple(p.vertices) for p in me.polygons]);uses={}
 for p in me.polygons:
  for k in p.edge_keys:uses[k]=uses.get(k,0)+1
 rim=[i for k,n in uses.items() if n==1 for i in k];kd=KDTree(len(rim))
 for i,v in enumerate(rim):kd.insert(me.vertices[v].co,i)
 kd.balance()
 for v in body.data.vertices:
  loc,nor,_,dist=bvh.find_nearest(v.co,.14)
  if loc is None:continue
  inside=smooth(.0,.09,kd.find(loc)[2]);gap=(loc-v.co).dot(nor)
  if gap<.035 and inside>0:v.co-=nor*(.035-gap)*inside

def suspenders(rig,shirt):
 """Elastic straps laid on the T-shirt itself: over the shoulders, crossed at the back,
 weighted like the cotton beneath them so they never float."""
 band=material('Travis suspenders',color=(.012,.015,.015,1),rough=.86);metal=material('Travis suspender clips',color=(.45,.44,.40,1),rough=.35);metal.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=.9
 me=shirt.data;polys=[tuple(p.vertices) for p in me.polygons];bvh=BVHTree.FromPolygons([v.co for v in me.vertices],polys);names={g.index:g.name for g in shirt.vertex_groups}
 verts=[];tris=[];weights_out=[];kinds=[]
 def lay(p,lift):
  loc,nor,i,_=bvh.find_nearest(p);w={};total=0
  for k in polys[i]:
   f=1/max(1e-4,(me.vertices[k].co-loc).length);total+=f
   for g in me.vertices[k].groups:w[names[g.group]]=w.get(names[g.group],0)+g.weight*f
  verts.append(loc+nor*lift);weights_out.append({n:x/total for n,x in w.items() if x/total>.01});return len(verts)-1
 n=56;centre=Vector((0,.04,2.72))
 for sign in [-1,1]:
  line=[]
  for j in range(n+1):
   t=j/n
   # Up the front, over the shoulder in a fan, then diagonally across the back.
   if t<.34:u=t/.34;z=1.98+(2.72-1.98)*u;d=Vector((0,-1,0));o=Vector((sign*(.325-.055*u),0,z))
   elif t<.62:u=(t-.34)/.28*math.pi;d=Vector((0,-math.cos(u),math.sin(u)));o=Vector((sign*(.27-.03*math.sin(u)),centre.y*math.sin(u),2.72))
   else:u=(t-.62)/.38;z=2.72-(2.72-1.98)*u;d=Vector((0,1,0));o=Vector((sign*(.27-.55*u),0,z))
   hit=bvh.ray_cast(o+d*1.5,-d);line.append(hit[0] if hit[0] is not None else o+d*.33)
  for _ in range(2):line=[line[0]]+[(line[i-1]+line[i]*2+line[i+1])/4 for i in range(1,n)]+[line[-1]]
  start=len(verts)
  for j,p in enumerate(line):
   tangent=(line[min(n,j+1)]-line[max(0,j-1)]).normalized();nor=bvh.find_nearest(p)[1];side=tangent.cross(nor).normalized()
   for s,lift in [(-1,.008),(-.86,.020),(.86,.020),(1,.008)]:lay(p+side*s*.034,lift)
   if j:
    a=start+(j-1)*4
    for k in range(3):tris.append((a+k,a+k+1,a+k+5,a+k+4));kinds.append(0)
  for j in [0,n]: # a clip at each end
   p=line[j];q=line[1 if j==0 else n-1];t=(q-p).normalized();nor=bvh.find_nearest(p)[1];side=t.cross(nor).normalized()
   ring=[lay(p+side*x+t*y,l) for l in [.004,.026] for x,y in [(-.042,-.045),(.042,-.045),(.042,.035),(-.042,.035)]]
   for f in [(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:tris.append(tuple(ring[i] for i in f));kinds.append(1)
 o=rigid_mesh('Travis black suspenders',verts,tris,band,rig,'spine01');o.data.materials.append(metal);o.vertex_groups.clear()
 for poly,k in zip(o.data.polygons,kinds):poly.material_index=k
 for i,w in enumerate(weights_out):
  for name,x in w.items():(o.vertex_groups.get(name) or o.vertex_groups.new(name=name)).add([i],x,'REPLACE')
 bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(o.data);bm.free()
