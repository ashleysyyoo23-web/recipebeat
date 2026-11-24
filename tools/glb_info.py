import struct, json, sys
def info(p):
    with open(p,'rb') as f:
        magic,ver,length=struct.unpack('<4sII',f.read(12)); cl,ct=struct.unpack('<I4s',f.read(8)); j=json.loads(f.read(cl))
    acc=j.get('accessors',[]); bv=j.get('bufferViews',[])
    tris=0; verts=0
    for m in j.get('meshes',[]):
        for pr in m['primitives']:
            verts+=acc[pr['attributes']['POSITION']]['count']
            if 'indices' in pr: tris+=acc[pr['indices']]['count']//3
    imgs=[(i.get('mimeType'), bv[i['bufferView']]['byteLength']//1024 if 'bufferView' in i else 'uri') for i in j.get('images',[])]
    skins=j.get('skins',[]); anims=j.get('animations',[])
    names=[n.get('name') for n in j['nodes']]
    print(p.split('/')[-1], 'MB', round(length/1e6,1)); print(' meshes',len(j.get('meshes',[])),'verts',verts,'tris',tris,'mats',len(j.get('materials',[])))
    print(' images',imgs); print(' skins',[(s.get('name'),len(s['joints'])) for s in skins],'anims',[a.get('name') for a in anims])
    print(' ext',j.get('extensionsUsed'), 'nodes',len(j['nodes']))
    return j
for p in sys.argv[1:]: info(p)
