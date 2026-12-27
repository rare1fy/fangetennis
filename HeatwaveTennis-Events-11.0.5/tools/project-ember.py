"""Reproject the Q-style Ember turnaround onto the finished Hunyuan rig.

python -B tools/project-ember.py TennisV8/models/EmberHuman.glb destination.glb

The input may already have this texture. Uses the bind pose, so animations,
normals, blended bones and the racket stay untouched. Requires numpy, Pillow.
"""
import argparse
import io
from pathlib import Path
import runpy

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
skin = runpy.run_path(str(ROOT / 'tools/skin-human.py'))
skin['SIZE']['VEC2'] = 2
read_glb = skin['read_glb']
attribute = skin['attribute']
fade = skin['fade']
save_glb = skin['save_glb']
W, H = 2048, 1024

# Same neutral albedo palette as the original vertex colours. The sheet
# includes directional lighting, which should only contribute fine detail.
SKIN, HAIR = (247, 151, 78), (246, 61, 22)
JERSEY, NAVY, IVORY = (239, 35, 29), (35, 39, 68), (255, 239, 207)


def blend(a, b, t):
    return a + t[..., None] * (np.asarray(b, dtype=np.float32) - a)


def canvas(width, height, base):
    return np.full((height, width, 3), base, dtype=np.float32)


def tile(w, h):
    y, x = np.indices((h, w), dtype=np.float32)
    return x + .5, y + .5


def albedo(sheet):
    source = Image.open(sheet).convert('RGB')
    if source.size != (1774, 887):
        raise ValueError('Expected the original EmberHuman turnaround.')
    art = np.asarray(source.resize((3548, 1774), Image.Resampling.LANCZOS), dtype=np.float32)
    atlas = np.full((H, W, 3), 255, dtype=np.uint8)

    def place(left, top, rgb):
        h, w = rgb.shape[:2]
        atlas[top:top+h, left:left+w] = np.clip(rgb+.5, 0, 255).astype('uint8')

    # The front chart is planar over the brows, eyes, glints and smile. It
    # continues around the ears and meets at the back of the headband.
    u, v = tile(1432, 880)
    x, y = (u-716)*.5, v*.5
    a = np.abs(x)
    head = canvas(1432, 880, SKIN)
    # Front, profile and rear reference heights. Use a continuous cloth
    # strip, since profile photos occlude the temple with the ear.
    t = np.clip(a / 320., 0., 1.)
    lift = .5 - .5*np.cos(np.pi*t)
    top = 150 + 97*lift
    bottom = 213 + 94*lift
    # Contour the sideburn around the actual ear rather than painting
    # through it when the texture turns around the silhouette.
    end = 281 + 32*np.exp(-((a-127)/12.)**2)
    part = 115 + 8*fade(y, 236, 310)
    hair = np.maximum(fade(a-part, -.6, .6)*fade(y-end, .55, -.55),
                      fade(a, 182, 183)*fade(y, 400, 394))
    ear = fade(((a-177)/34.)**2 + ((y-329)/53.)**2, 1.07, .97)
    hair = np.maximum(hair*(1-ear), fade(y-top, .55, -.55))
    head = blend(head, HAIR, hair)
    cloth = fade(y-top, -.6, .6)*fade(y-bottom, .6, -.6)
    shade = 1 - .055*np.exp(-np.maximum(0., bottom-y)/5.)
    head = blend(head, np.asarray(IVORY)*shade[..., None], cloth)
    # Exact feature pixels from the supplied sheet, with the broad baked
    # skin lighting attenuated to avoid double shading in the game.
    # Centre x=716 on the drawing's front view at x=312.
    face = art[:880, np.clip(np.arange(1432)-92, 0, 1431)]
    r, g, b = face.transpose(2, 0, 1)
    gate = fade(a, 109, 94)*fade(y, 221, 229)*fade(y, 382, 365)
    ink = np.maximum(fade(r, 222, 143), fade(g, 129, 79))
    glint = fade(b, 100, 164)
    nose = fade(((x-2)/23)**2 + ((y-326)/18)**2, 1.6, .7)
    detail = np.maximum.reduce([ink, glint, nose*.45])
    head = blend(head, face, gate*(.18+.82*detail))
    place(0, 0, head)

    # The collar and chevron are visible in the front view. Their seams
    # continue over a neutral jersey around both shoulders and the back.
    u, v = tile(600, 504)
    x, y = (u-300)*.5, v*.5+372
    ax = np.abs(x)
    shirt = canvas(600, 504, JERSEY)
    collar = fade(ax, 122, 127)*fade(y, 434, 431)
    shirt = blend(shirt, NAVY, collar)
    chest = art[744:1248, 324:924]
    r, g, b = chest.transpose(2, 0, 1)
    white = fade(g, 47, 210)*fade(b, 51, 164)
    navy = fade(r, 119, 58)*fade(g, 98, 63)
    throat = fade(r, 90, 142)*fade(g, 45, 100)*fade(b, 150, 85)*fade(y, 451, 442)
    patch = blend(canvas(600,504,JERSEY), IVORY, white)
    patch = blend(patch, NAVY, navy)
    patch = blend(patch, SKIN, throat)
    patch = blend(patch, chest, np.full_like(x, .15))
    patch = blend(patch, SKIN, fade(y+.82*ax, 445, 443))
    shirt = blend(shirt, patch, fade(ax, 83, 79)*fade(y, 545, 535)*fade(y, 409, 417))
    shirt = blend(shirt, SKIN, fade(y, 422, 410)*fade(ax, 89, 57))
    shirt = blend(shirt, SKIN, fade(y, 422, 418))
    place(1448, 0, shirt)

    # Cylindrical cuff and waistband sections use bone-local height so the
    # edges wrap cleanly when the elbows bend. Heel and toe have distinct UVs.
    u, v = tile(192, 480)
    y = 1.51 - v / 392.
    arm = canvas(192, 480, SKIN)
    arm = blend(arm, JERSEY, fade(y, 1.182, 1.188))
    arm = blend(arm, IVORY, fade(y,.701,.706)*fade(y,.923,.918))
    place(1448, 536, arm)
    u, v = tile(376, 480)
    y = .99 - v / 460.
    leg = canvas(376, 480, SKIN)
    leg = blend(leg, JERSEY, fade(y, .883, .889))
    leg = blend(leg, NAVY, fade(y,.561,.566)*fade(y,.889,.883))
    leg = blend(leg, IVORY, fade(y,.423,.417))
    leg = blend(leg, JERSEY, fade(y,.256,.25)*fade(y,.067,.072))
    lace = ((u-188)/30.)**4 + ((y-.189)/.028)**2
    leg = blend(leg, IVORY, fade(lace, 1.1, .9))
    leg = blend(leg, JERSEY, fade(y,.024,.02))
    place(1664, 536, leg)
    data = io.BytesIO()
    Image.fromarray(atlas).save(data, format='PNG', optimize=True)
    return data.getvalue()


def project(pos, tri, arm_weight):
    # Chart assignment is per face. Splitting only the UV boundaries keeps
    # all neighbouring vertices on the same blended surface.
    p = pos[tri].mean(axis=1)
    group = np.where(p[:, 1] >= 1.545, 0,
                     np.where(arm_weight[tri].mean(axis=1) > .5, 2,
                              np.where(p[:, 1] > .94, 1, 3)))
    # Leave the unmarked flame tips and palms in their source vertex colours.
    untouched = (pos[tri, 1].min(axis=1) > 2.72) | ((group == 2) & (pos[tri, 1].max(axis=1) < .67))
    group[untouched] = 4
    back = (p[:, 2] < np.where(group == 3, .07, 0)) & ((group == 0) | (group == 1) | (group == 3))
    keys = np.column_stack((tri.ravel(), np.repeat(group, 3), np.repeat(back, 3)))
    vertices, remap = np.unique(keys, axis=0, return_inverse=True)
    ids, kind, rear = vertices.T
    x, y, z = pos[ids].T
    u, v = np.zeros_like(x), np.zeros_like(x)

    # Fold the detail-free, symmetric rear chart around the nape. Keep the
    # whole facial region planar to prevent the nose shifting the mouth.
    a = np.arctan2(abs(x), z)
    sign = np.where((x < 0) & ~rear.astype(bool), -1, 1)
    front = abs(x)/.0036
    q = fade(a, .66, 1.11)
    around = (1-q)*front + q*(110+(a-.76)*88)
    region = kind == 0
    u[region] = 716 + 2*(sign*around)[region]
    v[region] = 2*(405-(y[region]-1.56)*(392/1.54))

    region = kind == 1
    q = fade(a, .86, 1.31)
    around = (1-q)*abs(x)/.00375 + q*(97+(a-1.2)*19.)
    u[region] = 1748 + 2*(sign*around)[region]
    h = np.interp(y, [.81, .912, 1.40, 1.56, 1.64], [619, 590, 453, 405, 381])
    v[region] = 2*(h[region]-372)

    region = kind == 2
    u[region] = 1544 + z[region]*210.
    v[region] = 536 + (1.51-y[region])*392
    region = kind == 3
    theta = np.arctan2(abs(x)-.195, z-.07)
    u[region] = 1852 + np.where(rear[region], np.abs(theta[region]), theta[region])*52.
    v[region] = 536 + (.99-y[region])*460.
    u[kind == 4], v[kind == 4] = 600., 954.
    st = np.column_stack((u / W, v / H))
    if not np.isfinite(st).all() or np.any((st <= 0) | (st >= 1)):
        raise ValueError(f'Unexpected UV bounds {st.min(axis=0)} .. {st.max(axis=0)}')
    return ids, remap.reshape(-1, 3), st, kind == 4


def reproject(path, output, sheet):
    doc, buf = read_glb(path)
    body = next(p for m in doc['meshes'] for p in m['primitives'] if 'JOINTS_0' in p['attributes'])
    attrs = body['attributes']
    names = [doc['nodes'][j]['name'] for j in doc['skins'][0]['joints']]
    source_id = doc.get('extras', {}).get('provenance', {}).get('geometrySHA256')
    if len(names) != 27 or source_id != '5e35a9be1151117478f24818e987c1805429d41cb90bcb10e36dbe661f3cd50b':
        raise ValueError('Expected the finished human player rig.')
    streams = {k: attribute(doc, buf, n) for k, n in attrs.items() if k != 'TEXCOORD_0'}
    tri = attribute(doc, buf, body['indices']).reshape(-1, 3)
    arms = [i for i, name in enumerate(names) if name.startswith(('Arm', 'Elbow', 'Wrist'))]
    weights = (np.isin(streams['JOINTS_0'], arms)*streams['WEIGHTS_0']).sum(axis=1)
    ids, faces, st, unpainted = project(streams['POSITION'], tri, weights)
    if not np.array_equal(ids[faces], tri) or len(ids) >= 65536:
        raise ValueError('UV split corrupted the skinned topology.')
    if 'TEXCOORD_0' not in attrs:
        attrs['TEXCOORD_0'] = len(doc['accessors'])
        doc['accessors'].append({'bufferView': len(doc['bufferViews']), 'componentType': 5126,
                                 'count': len(ids), 'type': 'VEC2'})
        doc['bufferViews'].append({'buffer': 0, 'byteLength': 0, 'target': 34962})
        doc['images'] = [{'mimeType':'image/png', 'bufferView':len(doc['bufferViews'])}]
        doc['bufferViews'].append({'buffer': 0, 'byteLength': 0})
        doc['textures'] = [{'source': 0, 'sampler': 0}]
        doc['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}]
    material = doc['materials'][body['material']]['pbrMetallicRoughness']
    material['baseColorTexture'] = {'index': 0}
    png = albedo(sheet)
    doc['bufferViews'][doc['images'][0]['bufferView']].update(byteOffset=len(buf), byteLength=len(png))
    edits = {attrs[k]: (data[ids], doc['accessors'][attrs[k]]['componentType']) for k, data in streams.items()}
    edits[attrs['TEXCOORD_0']] = st, 5126
    colours = np.ones((len(ids), 3), dtype=np.float32)
    colours[unpainted] = streams['COLOR_0'][ids[unpainted]]
    edits[attrs['COLOR_0']] = colours, 5126
    edits[body['indices']] = faces, 5123
    save_glb(output, doc, buf+png, edits)
    print(f'{len(ids)} vertices, {len(faces)} faces, {W}x{H} PNG {len(png)} bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--sheet', type=Path, default=ROOT/'TennisV8/art/EmberHuman.png')
    args = parser.parse_args()
    if args.source.resolve() == args.output.resolve():
        parser.error('Choose a separate output file.')
    reproject(args.source, args.output, args.sheet)

