import sys
from PIL import Image
a=Image.open(sys.argv[1]).convert('RGB'); b=Image.open(sys.argv[2]).convert('RGB')
h=max(a.height,b.height); im=Image.new('RGB',(a.width+b.width+20,h),(255,0,255)); im.paste(a,(0,0)); im.paste(b,(a.width+20,0))
s=float(sys.argv[4]) if len(sys.argv)>4 else 0.75
im=im.resize((int(im.width*s),int(im.height*s))); im.save(sys.argv[3])
