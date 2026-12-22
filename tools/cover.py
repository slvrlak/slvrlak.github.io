"""Makes every site image from one cover file. The original is only read, never changed.
   python tools/cover.py "path/to/cover.png" """
import pathlib, sys
from PIL import Image, ImageOps
if len(sys.argv) != 2: sys.exit('사용법: python tools/cover.py "커버 파일"')
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).resolve().parent.parent / "assets"
if src.resolve().parent == out: sys.exit("assets 폴더 밖에 있는 원본 파일을 지정하세요.")
im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
if min(im.size) < 552: sys.exit(f"커버가 너무 작습니다: {im.size}. 한 변이 552px 이상이어야 합니다.")
if abs(im.width - im.height) > max(im.size) * .01: sys.exit(f"정사각형이 아닙니다: {im.size}. 잘리지 않도록 직접 정사각형으로 맞춘 파일을 주세요.")
size = lambda n: im.resize((n, n), Image.LANCZOS)
def jpg(img, name, limit):
    for q in range(90, 59, -5):
        img.save(out / name, quality=q, progressive=True, optimize=True)
        if (out / name).stat().st_size <= limit: break
    print(f"{name}: {img.width}x{img.height}, {(out / name).stat().st_size // 1024} KB")
jpg(size(552), "cover.jpg", 200_000)
card = Image.new("RGB", (1200, 630), (9, 14, 19)); card.paste(size(470), (365, 80)); jpg(card, "share.jpg", 250_000)
for n in (180, 48): size(n).save(out / f"icon-{n}.png", optimize=True)
print("파비콘과 홈 화면 아이콘도 새로 만들었습니다.")
