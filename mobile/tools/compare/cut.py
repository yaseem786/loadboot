# cut.py in.png prefix [piece_h] — trims the empty tail, halves, and writes prefix-1.png, prefix-2.png … (pieces for reading)
import sys
from PIL import Image, ImageChops
im = Image.open(sys.argv[1]).convert('RGB')
bg = Image.new('RGB', im.size, im.getpixel((2, im.size[1] - 2)))
box = ImageChops.difference(im, bg).getbbox()
if box: im = im.crop((0, 0, im.size[0], min(im.size[1], box[3] + 20)))
im = im.resize((im.size[0] // 2, im.size[1] // 2))
ph = int(sys.argv[3]) if len(sys.argv) > 3 else 1500
n = 0
for y in range(0, im.size[1], ph):
    n += 1; im.crop((0, y, im.size[0], min(im.size[1], y + ph))).save(f'{sys.argv[2]}-{n}.png')
print(im.size, n)
