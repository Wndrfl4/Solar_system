"""Генерирует assets/models/solar-system.glb (модель для AR) с текстурами, Луной и поясом астероидов. Запуск: python make_model.py"""
import numpy as np, trimesh
from PIL import Image
from trimesh.visual.material import PBRMaterial
from trimesh.visual import TextureVisuals
# имя, текстура, радиус, радиус орбиты, угол (условные размеры, не в масштабе; единицы как в js/data.js, /100)
P=[("Sun","sunmap",6,0,0),("Mercury","mercurymap",.8,9,.5),("Venus","venusmap",1.4,12.5,2),("Earth","earthmap1k",1.5,16.5,3.4),
("Mars","marsmap1k",1.1,20.5,5),("Jupiter","jupitermap",3.5,28,1.2),("Saturn","saturnmap",3,34,4.2),("Uranus","uranusmap",2,38.5,2.8),("Neptune","neptunemap",2,42.5,.2)]
def tex(n):
    im=Image.open(f"assets/textures/{n}.jpg").convert("RGB"); return im.resize((512,256))
def uvsphere(r,W=48,H=24):
    v=[];uv=[]
    for i in range(H+1):
        for j in range(W+1):
            t=i/H*np.pi; p=j/W*2*np.pi
            v.append([-r*np.cos(p)*np.sin(t),r*np.cos(t),r*np.sin(p)*np.sin(t)]); uv.append([j/W,1-i/H])
    f=[]
    for i in range(H):
        for j in range(W):
            a=i*(W+1)+j+1;b=i*(W+1)+j;c=(i+1)*(W+1)+j;d=(i+1)*(W+1)+j+1
            if i!=0:f.append([a,b,d])
            if i!=H-1:f.append([b,c,d])
    m=trimesh.Trimesh(np.array(v)/100,np.array(f),process=False)
    if m.volume<0:m.faces=m.faces[:,::-1]
    return m,np.array(uv)
def textured(r,name,sun=False):
    m,uv=uvsphere(r); im=tex(name)
    mat=PBRMaterial(baseColorTexture=im,roughnessFactor=.9,metallicFactor=0,**({"emissiveTexture":im,"emissiveFactor":[1,1,1]} if sun else {}))
    m.visual=TextureVisuals(uv=uv,material=mat,image=im); return m
def flat(m,c,emit=False):
    f=[c[0]/255,c[1]/255,c[2]/255,1]; m.visual=TextureVisuals(material=PBRMaterial(baseColorFactor=f,roughnessFactor=.9,metallicFactor=0)); return m
flatrot=trimesh.transformations.rotation_matrix(-np.pi/2,[1,0,0])
sc=trimesh.Scene()
for n,t,r,d,a in P:
    pos=[d*np.cos(a)/100,0,d*np.sin(a)/100]
    s=textured(r,t,n=="Sun"); s.apply_translation(pos); sc.add_geometry(s,node_name=n)
    if d:
        o=flat(trimesh.creation.annulus((d-.07)/100,(d+.07)/100,.0006),(90,100,130)); o.apply_transform(flatrot); sc.add_geometry(o,node_name=n+"_orbit")
    if n=="Saturn":
        g=flat(trimesh.creation.annulus(.04,.058,.0008),(200,175,125)); g.apply_transform(flatrot); g.apply_translation(pos); sc.add_geometry(g,node_name="Saturn_ring")
    if n=="Earth":
        mo=textured(.4,"moonmap1k"); mo.apply_translation([pos[0]+.032,0,pos[2]]); sc.add_geometry(mo,node_name="Moon")
rng=np.random.default_rng(7); parts=[]
for _ in range(350):
    a=rng.uniform(0,2*np.pi); d=rng.uniform(22.4,24.4)/100
    m=trimesh.creation.icosphere(subdivisions=0,radius=rng.uniform(.06,.16)/100); m.apply_translation([d*np.cos(a),rng.uniform(-.004,.004),d*np.sin(a)]); parts.append(m)
belt=flat(trimesh.util.concatenate(parts),(140,130,120)); sc.add_geometry(belt,node_name="AsteroidBelt")
sc.export("assets/models/solar-system.glb"); print("ok")
