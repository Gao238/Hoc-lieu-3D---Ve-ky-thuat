"""Export the bundled SVGs to gallery PNGs and a printable reference PDF.

Optional maintenance tool: Python 3, PyMuPDF, ReportLab and Inkscape.
The offline HTML lessons do not need these tools to run.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json
import subprocess
import tempfile
import fitz
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib import colors

ROOT = Path(__file__).resolve().parents[1]
FONT_ROOT = Path('/usr/share/fonts/truetype/dejavu')


def export(svg, output, kind, width=None):
    args = ['inkscape', str(svg), f'--export-type={kind}', f'--export-filename={output}']
    if width:
        args.append(f'--export-width={width}')
    if kind == 'pdf':
        args.append('--export-text-to-path')
    result = subprocess.run(args, capture_output=True, text=True, timeout=40)
    if result.returncode:
        raise RuntimeError(result.stderr)
    if not output.exists() or output.stat().st_size < 500:
        raise RuntimeError(f'Export missing: {output}')


def make_cover(path):
    c = canvas.Canvas(str(path), pagesize=A4)
    w, h = A4
    c.setFillColor(colors.HexColor('#0e496e')); c.rect(0,h-180,w,180,fill=1,stroke=0)
    c.setFillColor(colors.white); c.setFont('DVB',25)
    c.drawString(42,h-65,'BỘ PHIẾU ĐỐI CHIẾU')
    c.setFont('DV',17); c.drawString(42,h-99,'VẼ KỸ THUẬT · 8 MẪU')
    c.setFont('DV',11); c.drawString(42,h-135,'Ba hình chiếu cùng tỷ lệ · Hình cắt A–A · Hình cắt B–B')
    c.setFillColor(colors.HexColor('#203c50')); y=h-219
    lines = [
        ('CÁCH DÙNG', 'DVB', 13),
        ('Mỗi mẫu có ba phiếu: tổng hợp hình chiếu, hình cắt đứng và hình cắt cạnh.', 'DV', 10),
        ('Tự vẽ trước, rồi đối chiếu hướng nhìn, đường nét và vùng vật liệu.', 'DV', 10),
        ('Các hình trong mỗi phiếu dùng chung tỷ lệ hình học để dóng hình.', 'DV', 10),
        ('PDF tự co theo khổ giấy: không coi kích thước in là tỷ lệ vật lý 1:1.', 'DV', 10),
        ('', 'DV', 10),
        ('VỊ TRÍ CẮT', 'DVB', 13),
        ('A–A lấy đúng vị trí mặc định của bản tương tác; B–B qua giữa chiều dài.', 'DV', 10),
        ('Mẫu 03: Z = −7,86 mm. Mẫu 08: Z = −11,5 mm.', 'DV', 10),
        ('Tọa độ mặt phẳng được ghi trực tiếp trên từng hình cắt.', 'DV', 10),
        ('', 'DV', 10),
        ('ĐỌC VÙNG TRẮNG ĐÚNG CÁCH', 'DVB', 13),
        ('Vùng trắng có thể là lỗ rỗng, phần phía sau hoặc gân không gạch theo', 'DV', 10),
        ('quy ước. Xem cấu tạo và ghi chú, không suy ra chỉ từ màu nền.', 'DV', 10),
        ('Mẫu 04 có ví dụ riêng ở cuối tập: gân cắt dọc được để trắng,', 'DV', 10),
        ('nhưng vẫn là vật liệu đặc. Phần thân và đế tiếp tục được gạch.', 'DV', 10),
        ('', 'DV', 10),
        ('NGUỒN VÀ PHẠM VI', 'DVB', 13),
        ('Trần Hữu Quế – Nguyễn Văn Tuấn, Bài tập Vẽ kỹ thuật cơ khí,', 'DV', 10),
        ('Tập một, bài 2.01, trang 5–6; yêu cầu bài tập tại trang 1.', 'DV', 10),
        ('Trần Hữu Quế, Vẽ kỹ thuật cơ khí, Tập một, Chương 3.', 'DV', 10),
        ('A–A/B–B là bài luyện bổ sung. Phiếu hỗ trợ đọc hình; bài nộp', 'DV', 10),
        ('hoàn chỉnh còn cần ghi kích thước theo hình đề bài.', 'DV', 10),
    ]
    for value,font,size in lines:
        c.setFont(font,size); c.drawString(42,y,value); y-=21 if size>=13 else 18
    c.setFont('DV',9); c.setFillColor(colors.HexColor('#637a88'))
    c.drawString(42,42,'Bản hoàn thiện 2.0 · 22/11/2026 · Mở index.html để sử dụng mô hình tương tác')
    c.showPage(); c.save()


def page_frame(path, number, entry, label, note):
    c=canvas.Canvas(str(path),pagesize=A4); w,h=A4
    c.setFillColor(colors.HexColor('#0e496e')); c.rect(0,h-86,w,86,fill=1,stroke=0)
    c.setFillColor(colors.white); c.setFont('DVB',16)
    c.drawString(35,h-32,f'MẪU {entry["num"]} · {label}')
    c.setFont('DV',10); c.drawString(35,h-55,f'Bài gốc: {entry["sourceExercise"]} · {entry["title"]}')
    c.setFillColor(colors.HexColor('#526777')); c.setFont('DV',9)
    c.drawString(35,h-108,'Kích thước bao (Dài × Cao × Sâu): '+' × '.join(f'{v:g}' for v in entry['size'])+' mm')
    y=90
    for line in note:
        c.drawString(35,y,line); y-=15
    c.setStrokeColor(colors.HexColor('#c9d9e3')); c.line(35,43,w-35,43)
    c.setFont('DV',8); c.drawString(35,28,'Học liệu 3D · Phiếu đối chiếu · Tham khảo hình kích thước khi hoàn thiện bài vẽ')
    c.drawRightString(w-35,28,f'{number}')
    c.showPage(); c.save()


def main():
    pdfmetrics.registerFont(TTFont('DV',str(FONT_ROOT/'DejaVuSans.ttf')))
    pdfmetrics.registerFont(TTFont('DVB',str(FONT_ROOT/'DejaVuSans-Bold.ttf')))
    catalog=json.loads((ROOT/'assets/models.json').read_text(encoding='utf-8'))
    gallery=ROOT/'DOI_CHIEU_16_HINH_CAT_DUNG_NGUYEN_LY'
    svgs=sorted(gallery.glob('MAU_*.svg'))
    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(lambda p: export(p,p.with_suffix('.png'),'png',1184),svgs))
    with tempfile.TemporaryDirectory(prefix='hoclieu_reference_') as temporary:
        tmp=Path(temporary)
        cover=tmp/'cover.pdf'; make_cover(cover)
        book=fitz.open(cover); toc=[[1,'Cách dùng và nguồn',1]]
        plans=[]
        for entry in catalog:
            n=entry['num']; folder=ROOT/entry['folder']
            plans.extend([
                (entry,'BA HÌNH CHIẾU',folder/'ba_hinh_chieu.svg',[
                    'Đứng ở trên, bằng ở dưới, cạnh bên phải theo phương pháp góc thứ nhất.',
                    'Các hình dùng chung tỷ lệ; các nét trên phiếu chưa thay cho ghi kích thước.']),
                (entry,'HÌNH CẮT ĐỨNG A–A',gallery/f'MAU_{n}_DUNG_AA.svg',[
                    'A–A song song XY: giữ Z ≤ Z₀, bỏ Z > Z₀; nhìn từ +Z theo −Z.',
                    'Nét thấy phía sau và vùng gạch vật liệu cùng tạo thành hình cắt.']),
                (entry,'HÌNH CẮT CẠNH B–B',gallery/f'MAU_{n}_CANH_BB.svg',[
                    'B–B song song YZ: giữ X ≥ X₀, bỏ X < X₀; nhìn từ −X theo +X.',
                    'B–B ở giữa chiều dài vật thể; hình chiếu đứng bên trái để xác định vết cắt.']),
            ])
        extra=ROOT/'tai-lieu/MAU_04_QUY_UOC_GAN.svg'
        if extra.exists():
            plans.append((catalog[3],'VÍ DỤ GÂN CẮT DỌC',extra,[
                'Ví dụ A–A tại Z = −28,33 mm: chỉ bỏ gạch vùng gân trợ lực cắt dọc.',
                'Gân để trắng vẫn là vật liệu đặc; không vẽ thêm đường phân chia gân với thân.',
                'Mặt phẳng mặc định của Mẫu 04 ở Z = −17 mm không đi dọc vùng gân này.']))
        for index,(entry,label,svg,notes) in enumerate(plans,2):
            vector=tmp/f'vector_{index}.pdf'; export(svg,vector,'pdf')
            frame=tmp/f'frame_{index}.pdf'; page_frame(frame,index,entry,label,notes)
            frame_doc=fitz.open(frame); page=frame_doc[0]
            drawing=fitz.open(vector)
            page.show_pdf_page(fitz.Rect(35,126,A4[0]-35,A4[1]-122),drawing,0,keep_proportion=True)
            book.insert_pdf(frame_doc)
            toc.append([1,f'Mẫu {entry["num"]} · {label}',index])
        book.set_toc(toc)
        book.set_metadata({'title':'Bộ phiếu đối chiếu Vẽ kỹ thuật - 8 mẫu','subject':'Ba hình chiếu và hình cắt toàn phần','author':'Học liệu 3D - nguồn giáo trình Trần Hữu Quế; Nguyễn Văn Tuấn'})
        output=ROOT/'tai-lieu/bo-hinh-doi-chieu.pdf'
        book.save(output,garbage=4,deflate=True)
        print(json.dumps({'pdf':str(output),'pages':len(book),'gallery_pngs':len(svgs),'bytes':output.stat().st_size},ensure_ascii=False))


if __name__=='__main__':
    main()
