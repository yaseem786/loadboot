# trim.py in.png out.png [maxh] — cuts the empty tail of a tall screenshot and halves it (for reading, not for comparing)
import sys
from PIL import Image, ImageChops
im = Image.open(sys.argv[1]).convert('RGB')
bg = Image.new('RGB', im.size, im.getpixel((2, im.size[1] - 2)))
box = ImageChops.difference(im, bg).getbbox()
if box: im = im.crop((0, 0, im.size[0], min(im.size[1], box[3] + 20)))
im = im.resize((im.size[0] // 2, im.size[1] // 2))
mh = int(sys.argv[3]) if len(sys.argv) > 3 else 0
if mh and im.size[1] > mh: im = im.crop((0, 0, im.size[0], mh))
im.save(sys.argv[2])
print(im.size)
