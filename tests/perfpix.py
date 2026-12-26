"""逐像素比兩個資料夾的 PNG：不同的像素數、最大差距"""
import sys, os
from PIL import Image, ImageChops
a, b = sys.argv[1:3]; bad = 0
for f in sorted(os.listdir(a)):
    x, y = (Image.open(os.path.join(d, f)).convert('RGB') for d in (a, b))
    if x.size != y.size: print(f, '尺寸不同', x.size, y.size); bad += 1; continue
    d = ImageChops.difference(x, y); m = max(e[1] for e in d.getextrema()); r, g, c = d.split(); n = sum(ImageChops.lighter(ImageChops.lighter(r, g), c).histogram()[1:]); bad += n > 0
    print(f'{f:24} 不同 {n:7} 個像素（{100 * n / x.size[0] / x.size[1]:.3f}%） 最大差 {m}', d.getbbox() or '')
print('全部相同' if not bad else f'{bad} 張不同')
