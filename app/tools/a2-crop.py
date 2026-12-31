# Builder A2: puts a band of rows of the plain copy above the same band of the app, for a close look.
#   python tools/a2-crop.py <Screen> <y0> <y1> [x0 x1] [port]
import sys
from PIL import Image
s, y0, y1 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
x0, x1 = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (0, 1440)
port = sys.argv[6] if len(sys.argv) > 6 else '8863'
d = f'test-results/a2-{port}/'
a = Image.open(d + f'plain-{s}.png').crop((x0, y0, x1, y1))
b = Image.open(d + f'app-{s}.png').crop((x0, y0, x1, y1))
out = Image.new('RGB', (x1 - x0, 2 * (y1 - y0) + 6), (255, 0, 0))
out.paste(a, (0, 0)); out.paste(b, (0, y1 - y0 + 6))
out.save(d + f'crop-{s}.png')
