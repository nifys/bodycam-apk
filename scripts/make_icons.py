#!/usr/bin/env python3
"""Генератор иконок BODYCAM (чистый Python, без зависимостей).
Рисует объектив bodycam: тёмный фон, cyan-кольцо, стекло, прицельные риски, красный REC."""
import zlib, struct, math, os

def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

def write_png(path, w, h, px):
    raw = b''.join(b'\x00' + bytes(px[y * w * 4:(y + 1) * w * 4]) for y in range(h))
    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(png)
    print('icon:', path, f'{w}x{h}')

def clamp(v, a=0.0, b=1.0):
    return a if v < a else b if v > b else v

def render(s, round_shape=False):
    px = bytearray(s * s * 4)
    cx, cy = .5, .54
    for y in range(s):
        v = (y + .5) / s
        for x in range(s):
            u = (x + .5) / s
            # маска формы
            if round_shape:
                d = math.hypot(u - .5, v - .5)
                alpha = clamp((.5 - d) * s + .5)
            else:
                r = .21
                qx = abs(u - .5) - (.5 - r)
                qy = abs(v - .5) - (.5 - r)
                dd = math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r
                alpha = clamp(.5 - dd * s)
            # фон-градиент
            t = v
            rr = 13 + (5 - 13) * t
            gg = 20 + (7 - 20) * t
            bb = 32 + (11 - 32) * t
            # виньетка
            vd = math.hypot(u - .5, v - .5)
            vig = 1 - clamp((vd - .28) * 1.1) * .55
            rr *= vig; gg *= vig; bb *= vig
            dl = math.hypot(u - cx, v - cy)
            # свечение кольца
            glow = math.exp(-((dl - .305) ** 2) / .004) * .35
            rr += 143 * glow * .4; gg += 216 * glow * .4; bb += 255 * glow * .4
            # стекло объектива
            if dl < .285:
                g = clamp(dl / .285)
                rr = 12 + (4 - 12) * g
                gg = 30 + (11 - 30) * g
                bb = 48 + (20 - 48) * g
                # блики
                sp = math.exp(-(((u - .40) ** 2 + (v - .42) ** 2)) / .006)
                rr += 200 * sp; gg += 225 * sp; bb += 255 * sp
                sp2 = math.exp(-(((u - .63) ** 2 + (v - .66) ** 2)) / .0025) * .4
                rr += 120 * sp2; gg += 160 * sp2; bb += 200 * sp2
                # риски прицела
                tick = 0.0
                if abs(u - cx) < .007 and .10 < abs(v - cy) < .19: tick = 1
                if abs(v - cy) < .007 and .10 < abs(u - cx) < .19: tick = 1
                if tick:
                    rr = rr * .25 + 143 * .75; gg = gg * .25 + 216 * .75; bb = bb * .25 + 255 * .75
                # центральная точка
                if dl < .022:
                    rr, gg, bb = 255, 59, 48
            # кольцо
            ring = clamp((.012 - abs(dl - .305)) * s * .9)
            if ring > 0:
                rr = rr * (1 - ring) + 143 * ring
                gg = gg * (1 - ring) + 216 * ring
                bb = bb * (1 - ring) + 255 * ring
            # REC-точка
            rd = math.hypot(u - .80, v - .20)
            if rd < .05:
                rr, gg, bb = 255, 59, 48
            rgl = math.exp(-(rd ** 2) / .004) * .5
            rr += 255 * rgl * .5; gg += 40 * rgl; bb += 30 * rgl
            # сканлайны + шум
            if (y % 4) == 0:
                rr *= .9; gg *= .9; bb *= .9
            n = ((x * 73856093 ^ y * 19349663) % 97) / 97.0 - .5
            rr += n * 7; gg += n * 7; bb += n * 7
            i = (y * s + x) * 4
            px[i] = int(clamp(rr, 0, 255)); px[i + 1] = int(clamp(gg, 0, 255))
            px[i + 2] = int(clamp(bb, 0, 255)); px[i + 3] = int(alpha * 255)
    return px

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
for name, s in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    d = os.path.join(root, 'resources', 'android', 'mipmap-' + name)
    write_png(os.path.join(d, 'ic_launcher.png'), s, s, render(s))
    write_png(os.path.join(d, 'ic_launcher_round.png'), s, s, render(s, True))
write_png(os.path.join(root, 'resources', 'icon.png'), 512, 512, render(512))
print('готово ✔')
