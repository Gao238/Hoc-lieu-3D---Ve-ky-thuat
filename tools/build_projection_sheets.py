"""Rebuild common-scale orthographic sheets from the bundled source geometry.

Run with Python 3 + NumPy. The HTML lessons do not require Python.
Mau 01: project model feature edges, split at projected triangle boundaries,
and classify each interval by triangle depth. Mau 02-08: retain the supplied
visible/hidden vector linework, calibrated against the model bounding box.
"""
from pathlib import Path
import json
import math
import re
import xml.etree.ElementTree as ET
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
NS = 'http://www.w3.org/2000/svg'
ET.register_namespace('', NS)


def model(folder):
    source = (folder / 'geometry.js').read_text(encoding='utf-8')
    return json.loads(source[source.index('{'):].rstrip(';\n '))


def cross2(a, b):
    return a[0] * b[1] - a[1] * b[0]


def project_m01():
    folder = ROOT / 'mau-01'
    data = model(folder)
    triangles = np.asarray(data['positions']).reshape(-1, 3, 3)
    edges = np.asarray(data['edges']).reshape(-1, 2, 3)
    conversions = {
        'dung': lambda a: np.stack((a[..., 0], -a[..., 1], a[..., 2]), axis=-1),
        'bang': lambda a: np.stack((a[..., 0], a[..., 2], a[..., 1]), axis=-1),
        'canh': lambda a: np.stack((a[..., 2], -a[..., 1], -a[..., 0]), axis=-1),
    }
    for name, convert in conversions.items():
        tri = convert(triangles)
        projected = convert(edges)
        # Ignore edge-on faces; they cannot cover an area in this projection.
        determinants = np.array([cross2(t[1, :2]-t[0, :2], t[2, :2]-t[0, :2]) for t in tri])
        valid = abs(determinants) > 1e-10
        tri, determinants = tri[valid], determinants[valid]
        segments = []
        for edge in projected:
            a, b = edge
            direction = b[:2] - a[:2]
            length2 = float(direction @ direction)
            if length2 < 1e-12:
                continue
            splits = [0., 1.]
            for face in tri:
                for j in range(3):
                    c, d = face[j, :2], face[(j+1) % 3, :2]
                    span = d-c
                    denominator = cross2(direction, span)
                    if abs(denominator) > 1e-12:
                        t = cross2(c-a[:2], span) / denominator
                        u = cross2(c-a[:2], direction) / denominator
                        if -1e-8 <= t <= 1+1e-8 and -1e-8 <= u <= 1+1e-8:
                            splits.append(min(1., max(0., t)))
                    elif abs(cross2(c-a[:2], direction)) < 1e-8:
                        for point in (c, d):
                            t = float((point-a[:2]) @ direction) / length2
                            if 0 < t < 1:
                                splits.append(t)
            splits = sorted(set(round(t, 10) for t in splits))
            for start, end in zip(splits, splits[1:]):
                if end-start < 1e-7:
                    continue
                midpoint = a + (b-a) * ((start+end)/2)
                occluded = False
                for face, det in zip(tri, determinants):
                    pa = midpoint[:2] - face[0, :2]
                    e1, e2 = face[1, :2]-face[0, :2], face[2, :2]-face[0, :2]
                    u, v = cross2(pa, e2)/det, cross2(e1, pa)/det
                    if u >= -1e-7 and v >= -1e-7 and u+v <= 1+1e-7:
                        depth = face[0, 2] + u*(face[1, 2]-face[0, 2]) + v*(face[2, 2]-face[0, 2])
                        if depth > midpoint[2] + 3e-5:
                            occluded = True
                            break
                segments.append((a[:2]+direction*start, a[:2]+direction*end, occluded))
        all_points = projected[..., :2].reshape(-1, 2)
        lo, hi = all_points.min(0), all_points.max(0)
        center = (lo+hi)/2
        scale = min(775/(hi[0]-lo[0]), 565/(hi[1]-lo[1]))
        svg = ET.Element(f'{{{NS}}}svg', {'width':'900', 'height':'690', 'viewBox':'0 0 900 690'})
        ET.SubElement(svg, f'{{{NS}}}rect', {'width':'900','height':'690','fill':'white'})
        # Draw hidden paths first, so a coincident visible path takes priority.
        for hidden in (True, False):
            unique = set()
            for p, q, is_hidden in segments:
                if hidden != is_hidden:
                    continue
                p, q = (p-center)*scale+[450,345], (q-center)*scale+[450,345]
                key = tuple(sorted((tuple(np.round(p, 4)), tuple(np.round(q, 4)))))
                if key in unique:
                    continue
                unique.add(key)
                attrs = {'points':f'{p[0]:.4f},{p[1]:.4f} {q[0]:.4f},{q[1]:.4f}',
                         'stroke':'#333' if hidden else '#111', 'fill':'none',
                         'stroke-width':'2.0' if hidden else '3.45',
                         'stroke-linecap':'butt' if hidden else 'round'}
                if hidden:
                    attrs['stroke-dasharray'] = '11 7'
                ET.SubElement(svg, f'{{{NS}}}polyline', attrs)
        ET.ElementTree(svg).write(folder/f'hinh_chieu_{name}.svg', encoding='utf-8', xml_declaration=True)


def primitives(path):
    result = []
    for node in ET.parse(path).getroot():
        kind = node.tag.rsplit('}', 1)[-1]
        if kind == 'polyline':
            pts = np.asarray([[float(c) for c in p.split(',')] for p in node.get('points').split()])
        elif kind == 'line':
            pts = np.asarray([[float(node.get('x1')), float(node.get('y1'))], [float(node.get('x2')), float(node.get('y2'))]])
        else:
            continue
        line_type = 'center' if kind == 'line' else ('hidden' if node.get('stroke-dasharray') else 'visible')
        result.append((pts, line_type))
    visible = np.concatenate([pts for pts, line_type in result if line_type == 'visible'])
    lo, hi = visible.min(0), visible.max(0)
    return result, (lo+hi)/2, hi-lo


def apply_verified_axes():
    """Add only axes verified analytically in the supplied STEP surfaces."""
    metadata = json.loads((ROOT/'tools/projection_axes.json').read_text(encoding='utf-8'))
    for number, item in metadata['models'].items():
        folder = ROOT/f'mau-{number}'
        data = model(folder)
        low, high = np.asarray(data['bbox']['min']), np.asarray(data['bbox']['max'])
        domains = {
            'dung': (np.array([low[0],-high[1]]),np.array([high[0],-low[1]])),
            'bang': (np.array([low[0],low[2]]),np.array([high[0],high[2]])),
            'canh': (np.array([low[2],-high[1]]),np.array([high[2],-low[1]])),
        }
        for name, axes in item['views'].items():
            path = folder/f'hinh_chieu_{name}.svg'
            _, origin, native_span = primitives(path)
            physical_lo, physical_hi = domains[name]
            physical_center = (physical_lo+physical_hi)/2
            factor = native_span/(physical_hi-physical_lo)
            tree=ET.parse(path); svg=tree.getroot()
            # Existing <line> elements in these source files are centre lines.
            for child in list(svg):
                if child.tag.rsplit('}',1)[-1]=='line':
                    svg.remove(child)
            for index, axis in enumerate(axes,1):
                p,q=np.asarray(axis['points'],dtype=float)
                direction=(q-p)/np.linalg.norm(q-p)
                extension=axis.get('extension_mm',0)
                p,q=p-direction*extension,q+direction*extension
                p,q=(p-physical_center)*factor+origin,(q-physical_center)*factor+origin
                attrs={'x1':f'{p[0]:.4f}','y1':f'{p[1]:.4f}','x2':f'{q[0]:.4f}','y2':f'{q[1]:.4f}',
                       'stroke':'#475867','stroke-width':'1.45','stroke-dasharray':'18 5 3 5',
                       'fill':'none','data-feature-axis':axis['id']}
                svg.insert(index,ET.Element(f'{{{NS}}}line',attrs))
            tree.write(path,encoding='utf-8',xml_declaration=True)


def text(svg, x, y, value, size=19, color='#183b50', anchor='middle', weight=None):
    attrs = {'x':f'{x:.3f}', 'y':f'{y:.3f}', 'text-anchor':anchor,
             'font-family':'Arial, DejaVu Sans, sans-serif', 'font-size':str(size), 'fill':color}
    if weight:
        attrs['font-weight'] = weight
    ET.SubElement(svg, f'{{{NS}}}text', attrs).text = value


def build_sheets():
    checks = []
    for number in range(1, 9):
        folder = ROOT / f'mau-{number:02d}'
        data = model(folder)
        dx, dy, dz = data['size_mm']
        scale = min(760/(dx+dz), 495/(dy+dz))
        width, height = (dx+dz)*scale+100, (dy+dz)*scale+90
        left, top = (1000-width)/2, 140+(585-height)/2
        centers = {
            'dung': (left+dx*scale/2, top+dy*scale/2),
            'bang': (left+dx*scale/2, top+dy*scale+90+dz*scale/2),
            'canh': (left+dx*scale+100+dz*scale/2, top+dy*scale/2),
        }
        spans = {'dung':(dx,dy), 'bang':(dx,dz), 'canh':(dz,dy)}
        titles = {'dung':'Hình chiếu đứng', 'bang':'Hình chiếu bằng', 'canh':'Hình chiếu cạnh'}
        svg = ET.Element(f'{{{NS}}}svg', {'width':'1000','height':'820','viewBox':'0 0 1000 820', 'role':'img'})
        ET.SubElement(svg, f'{{{NS}}}title').text = f'Mẫu {number:02d}: ba hình chiếu cùng tỷ lệ, phương pháp góc thứ nhất'
        ET.SubElement(svg, f'{{{NS}}}rect', {'width':'1000','height':'820','fill':'white'})
        text(svg,500,34,f'MẪU {number:02d} · BA HÌNH CHIẾU VUÔNG GÓC',23,weight='700')
        text(svg,500,60,'Phương pháp góc thứ nhất · Các hình dùng chung một tỷ lệ',16)
        dimensions = {}
        for name in ('dung','canh','bang'):
            paths, origin, native_span = primitives(folder/f'hinh_chieu_{name}.svg')
            physical = np.asarray(spans[name])
            factors = physical / native_span * scale
            if abs(factors[0]/factors[1]-1) > 0.002:
                raise ValueError(f'Unexpected unequal source scale {number} {name}: {factors}')
            center = np.asarray(centers[name])
            text(svg,center[0],center[1]-physical[1]*scale/2-21,titles[name],17)
            for points, line_type in paths:
                points = (points-origin)*factors+center
                attrs = {'points':' '.join(f'{p[0]:.4f},{p[1]:.4f}' for p in points), 'fill':'none',
                         'stroke':'#111', 'stroke-width':{'visible':'2.05','hidden':'1.15','center':'0.95'}[line_type],
                         'stroke-linecap':'round' if line_type=='visible' else 'butt', 'stroke-linejoin':'round'}
                if line_type != 'visible':
                    attrs['stroke-dasharray'] = '8 4' if line_type=='hidden' else '16 4 2 4'
                ET.SubElement(svg, f'{{{NS}}}polyline', attrs)
            dimensions[name] = (physical*scale).tolist()
        text(svg,500,755,f'Kích thước bao: dài {dx:g} × cao {dy:g} × sâu {dz:g} mm',17)
        text(svg,500,780,'Nét liền: cạnh thấy · Nét đứt: cạnh khuất · Hình đối chiếu không thay bản vẽ ghi kích thước',14)
        text(svg,500,802,'Không đo kích thước vật lý trực tiếp trên màn hình; xem ảnh đề bài để ghi kích thước.',13,color='#526777')
        ET.ElementTree(svg).write(folder/'ba_hinh_chieu.svg', encoding='utf-8', xml_declaration=True)
        assert abs(dimensions['dung'][0]-dimensions['bang'][0])<1e-6
        assert abs(dimensions['dung'][1]-dimensions['canh'][1])<1e-6
        assert abs(dimensions['bang'][1]-dimensions['canh'][0])<1e-6
        checks.append({'sample':number,'units_per_mm':scale,'rendered_spans':dimensions,'shared_dimensions_match':True})
    (ROOT/'tools'/'projection_scale_checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2),encoding='utf-8')


if __name__ == '__main__':
    project_m01()
    apply_verified_axes()
    build_sheets()
    print('Built 8 common-scale sheets, 3 Mẫu 01 vector views and 20 verified centre-line segments.')
