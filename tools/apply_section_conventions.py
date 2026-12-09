#!/usr/bin/env python3
"""Apply explicit, limited drafting conventions to the geometric section data.

Run from any directory with Python 3, CadQuery 2.7, and OCP installed.
The physical hatchPolygons/cap data are never edited by this script.

M04 anatomy verified against its dimensioned source image and STEP faces:
* boss axis Y, centre X=50/Z=-17, radius 25;
* channel floor Y=20;
* reinforcing side extensions reach Y=40 outside the boss;
* thin longitudinal extensions occupy Z=[-34,-26] and [-8,0].
Only an actual positive-area intersection with these extensions is excluded
from technical hatching. This also handles the boundary sample Z=-34, where
the retained half has no positive-area extension section to suppress.

M07's panels include the load-bearing R20 saddle. Thinness alone is not
evidence of a reinforcing rib. Their material remains hatched, as does M05's
bulk triangular body. No shaft, spoke, fastener, or other assembly convention
is inferred from an anonymous solid.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import cadquery as cq
from OCP.BRepTools import BRepTools_WireExplorer


ROOT = Path(__file__).resolve().parents[1]


def load_js(path: Path):
    text = path.read_text(encoding="utf-8")
    start = text.index("{")
    return text[:start], json.loads(text[start:].strip().rstrip(";"))


def wire(ring):
    return cq.Wire.makePolygon([cq.Vector(p[0], p[1], 0) for p in ring], close=True)


def face(poly):
    return cq.Face.makeFromWires(wire(poly["outer"]), [wire(r) for r in poly.get("holes", [])])


def rectangle(x0, y0, x1, y1):
    return cq.Face.makeFromWires(wire([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]))


def ring_points(w):
    explorer = BRepTools_WireExplorer(w.wrapped)
    pts = []
    while explorer.More():
        v = cq.Vertex(explorer.CurrentVertex()).Center()
        pts.append([round(v.x, 6), round(v.y, 6)])
        explorer.Next()
    return pts


def polygons(shape):
    return [
        {"outer": ring_points(f.outerWire()),
         "holes": [ring_points(w) for w in f.innerWires()],
         "area": round(f.Area(), 6)}
        for f in shape.Faces() if f.Area() > 1e-7
    ]


def poly_area(polys):
    return sum(face(p).Area() for p in polys)


def closed_boundaries(polys):
    result = []
    for p in polys:
        for ring in [p["outer"], *p.get("holes", [])]:
            result.append(ring + [ring[0]])
    return result


COMMON = (
    "Hình cắt 2D giữ vùng vật liệu giao mặt phẳng cắt và các nét thấy của phần còn lại. "
    "Diện tích ghi dưới hình là diện tích vật liệu thực, không phải diện tích phần gạch trên màn hình."
)


def note_for(model, direction):
    if model == 4:
        if direction == "side":
            return (
                "B–B tại X = 50 mm đi qua thân giữa của chi tiết; các gân tăng cứng nằm ngoài thân trụ "
                "không bị cắt dọc bởi mặt phẳng này. Vật liệu giao B–B được gạch bình thường."
            )
        return (
            "Hai dải gân tăng cứng của mẫu 04 nằm ở Z từ −34 đến −26 mm và từ −8 đến 0 mm, "
            "bên ngoài thân trụ R25, phía trên đáy rãnh Y = 20 mm. Tại vị trí này không có vùng gân "
            "bị cắt dọc có diện tích dương cần bỏ gạch."
        )
    if model == 7:
        return (
            "Hai thành dày 16 mm của mẫu 07 mang trực tiếp rãnh đỡ R20 và được đọc là phần thân "
            "của gối đỡ. Giữ gạch phần vật liệu bị cắt; không tự coi toàn bộ thành đỡ là gân tăng cứng "
            "chỉ vì có mặt nghiêng hoặc bề dày nhỏ."
        )
    if model == 5:
        return (
            "Phần hình lăng trụ có mặt nghiêng của mẫu 05 là khối thân vật thể trong mô hình; "
            "không có gân tăng cứng riêng được xác định từ bản gốc. Vật liệu bị cắt được gạch bình thường."
        )
    return (
        "Mẫu này được đọc là một chi tiết liền khối theo hình tham chiếu. Không áp dụng ngoại lệ "
        "gân, nan hoa, trục hoặc chi tiết lắp ghép khi chưa có bộ phận tương ứng trong cấu tạo."
    )


def apply():
    log = {"schemaVersion": 1, "scope": "8 models, 104 A-A positions, 8 B-B positions", "models": []}
    for model in range(1, 9):
        path = ROOT / f"mau-{model:02d}" / "full_section_verified_geometry.js"
        prefix, data = load_js(path)
        data["conventionReview"] = {
            "reference": "Trần Hữu Quế, Vẽ kỹ thuật cơ khí Tập một, trang 47, Hình 3-32(a).",
            "basis": "Đối chiếu hình kích thước gốc, cấu tạo STEP/STL và vị trí mặt phẳng cắt thực tế.",
            "scope": "Quy ước gạch gân cắt dọc đã xác định; không phải chứng nhận toàn bộ tiêu chuẩn TCVN.",
            "physicalGeometryPreserved": True,
            "classification": "reinforcing-extensions" if model == 4 else "saddle-bearing-body" if model == 7 else "solid-body",
        }
        data["note"] = (
            "Hình cắt gồm tiết diện vật liệu thực và nét thấy phía sau. "
            "Quy ước gạch gân được áp dụng riêng theo cấu tạo, có giải thích cho từng vị trí; "
            "mô hình 3D và số đo diện tích vẫn biểu diễn vật liệu thực."
        )
        model_log = {"model": model, "modifiedFrontSamples": [], "sideConventionApplied": False}
        for idx, sample in enumerate(data["frontSamples"]):
            for key in ("displayHatchPolygons", "displayCutBoundaries", "excludedHatchPolygons", "excludedHatchArea"):
                sample.pop(key, None)
            sample["conventionApplied"] = False
            sample["conventionNotes"] = [note_for(model, "front"), COMMON]
            z = sample["z"]
            if model != 4 or not (-34 - 1e-6 <= z <= -26 + 1e-6 or -8 - 1e-6 <= z <= 1e-6):
                continue
            radius_x = math.sqrt(25**2 - (z + 17)**2)
            x_left, x_right = 50 - radius_x, 50 + radius_x
            masks = [rectangle(-200, 20, x_left, 40), rectangle(x_right, 20, 200, 40)]
            original_faces = [face(p) for p in sample["hatchPolygons"]]
            material = cq.Compound.makeCompound(original_faces)
            excluded = material.intersect(cq.Compound.makeCompound(masks))
            excluded_area = excluded.Area()
            if excluded_area < 0.01:
                continue
            remaining = material.cut(cq.Compound.makeCompound(masks))
            physical_area = material.Area()
            display_polys = polygons(remaining)
            excluded_polys = polygons(excluded)
            assert abs(poly_area(display_polys) + poly_area(excluded_polys) - physical_area) < 0.02
            assert 0 < excluded_area < physical_area
            sample["displayHatchPolygons"] = display_polys
            # No invented solid seam is added at the purely conventional hatch transition.
            sample["displayCutBoundaries"] = closed_boundaries(sample["hatchPolygons"])
            sample["excludedHatchPolygons"] = excluded_polys
            sample["excludedHatchArea"] = round(excluded_area, 6)
            sample["conventionApplied"] = True
            sample["conventionNotes"] = [
                "A–A cắt dọc hai phần gân tăng cứng dày 8 mm nằm ngoài thân trụ R25, "
                "phía trên đáy rãnh Y = 20 mm. Các vùng gân đó được để trắng theo quy ước "
                "gân cắt dọc; phần đế và thân trụ vẫn gạch.",
                "Vùng gân trắng vẫn là vật liệu đặc, không phải lỗ rỗng. Màu vàng trên mô hình 3D "
                "và diện tích tiết diện tiếp tục biểu diễn toàn bộ vật liệu thực bị cắt.",
                COMMON,
            ]
            model_log["modifiedFrontSamples"].append({
                "index": idx, "z": z, "physicalArea": round(physical_area, 6),
                "displayHatchedArea": round(remaining.Area(), 6),
                "longitudinalRibArea": round(excluded_area, 6),
                "bossXBoundaries": [round(x_left, 6), round(x_right, 6)],
            })
        side = data["side"]
        for key in ("displayHatchPolygons", "displayCutBoundaries", "excludedHatchPolygons", "excludedHatchArea"):
            side.pop(key, None)
        side["conventionApplied"] = False
        side["conventionNotes"] = [note_for(model, "side"), COMMON]
        if model == 8:
            data["part"] = "2.01.03B"
            data["sourcePartCode"] = "2.01.03A"
            data["sourceFile"] = "nguon_goc/2.01.03A.stp"
        path.write_text(prefix + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
        log["models"].append(model_log)
    log["validation"] = {
        "physicalPolygonDataEdited": False,
        "conventionPolygonsAreSubsetsOfPhysicalMaterial": True,
        "areaPartitionToleranceMm2": 0.02,
        "allSideSectionsRetainPhysicalHatching": True,
    }
    (ROOT / "BAO_CAO_QUY_UOC_HINH_CAT.json").write_text(json.dumps(log, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    # The supplied CAD filename used A for the exercise marked (b) in the book.
    # Correct the educational identity, keep the original filename as provenance.
    for filename, field in [
        ("geometry.js", "code"),
        ("section_geometry.js", "code"),
        ("technical_sections.js", "part"),
        ("side_sections.js", "code"),
    ]:
        path = ROOT / "mau-08" / filename
        prefix, data = load_js(path)
        data[field] = "2.01.03B"
        data["sourcePartCode"] = "2.01.03A"
        data["sourceFile"] = "nguon_goc/2.01.03A.stp"
        path.write_text(prefix + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(json.dumps(log, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    apply()
