"""Data-driven light, camera and lettering effects. No code comes from the ZIP."""

import math
from functools import lru_cache as cache
import cv2 as cv
import numpy as np

W, H = 1080, 1920
Y, X = np.mgrid[0:192, 0:108].astype(np.float32)


def sm(x, a, b):
    u = min(1.0, max(0.0, (x - a) / (b - a)))
    return u * u * u * (10 + u * (6 * u - 15))


def gate(i, a, b, k=12):
    return sm(i, a, a + k) * (1 - sm(i, b - k, b))


def mark(buf, mask, x, y, col, amount):
    if amount < 0.002:
        return
    h, w = mask.shape
    x, y = round(x - w / 2), round(y - h / 2)
    if x + w <= 0 or y + h <= 0 or y >= H or x >= W:
        return
    lo = max(0, -x)
    top = max(0, -y)
    crop = mask[top : min(h, H - y), lo : min(w, W - x)]
    view = buf[max(y, 0) : min(y + h, H), max(x, 0) : min(x + w, W)]
    idx = np.nonzero(crop)
    src = crop[idx].astype("float32")[:, None] * (amount / 255)
    dest = view[idx].astype("float32")
    old = (dest[:, 3:] / 255) * (1 - src)
    total = src + old
    dest[:, :3] = (old * dest[:, :3] + src * np.float32(col[::-1])) / np.maximum(
        0.0001, total
    )
    dest[:, 3:] = total * 255
    view[idx] = np.clip(dest + 0.5, 0, 255).astype("uint8")


def soft(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


@cache(120)
def parts(height, width, projection):
    # Work with the existing typeset silhouette. Break only across clear columns.
    used = np.frombuffer(projection, dtype="uint8") > 4
    edges = np.flatnonzero(used[1:] != used[:-1]) + 1
    segments = list(zip(edges[::2], edges[1::2]))
    groups = []
    for a, b in segments:
        if groups and (
            a - groups[-1][1] < 3 or b - a < 6 or groups[-1][1] - groups[-1][0] < 6
        ):
            groups[-1] = (groups[-1][0], b)
        else:
            groups.append((a, b))
    return groups


def occlude(layer, background, top, bottom, weight):
    # Soft matte for saturated magenta foreground objects in a bounded region.
    im = background[top:bottom]
    h, s, v = cv.split(cv.cvtColor(im, cv.COLOR_BGR2HSV))
    matte = (
        soft((h.astype("float32") - 154) / 13)
        * soft((s.astype("float32") - 110) / 55)
        * soft((v.astype("float32") - 108) / 48)
    )
    matte = cv.morphologyEx(matte, cv.MORPH_OPEN, np.ones((7, 7), np.uint8))
    matte = cv.GaussianBlur(matte, (15, 15), 3.2)
    matte[:28] *= np.linspace(0, 1, 28)[:, None]
    matte[-28:] *= np.linspace(1, 0, 28)[:, None]
    layer[top:bottom, :, 3] = np.uint8(
        layer[top:bottom, :, 3] * (1 - weight * matte) + 0.5
    )


def ripple(layer, mark, ink, x, y, i, strength):
    # Refracted, inverted light beneath the foot of the title.
    h, w = ink.shape
    rh = int(h * 0.62)
    yy, xx = np.mgrid[0:rh, 0:w].astype("float32")
    wav = np.sin(xx * 0.018 + yy * 0.56 - i * 0.225) + 0.55 * np.sin(
        xx * 0.057 - yy * 0.33 + i * 0.17
    )
    u = xx + (yy * 0.15 + 2) * wav
    v = h - 1 - yy * 1.75 + 1.4 * wav
    ref = cv.remap(ink, u, v, cv.INTER_LINEAR)
    ref = cv.GaussianBlur(ref, (13, 3), 3.9, 0.6)
    ref = np.uint8(
        ref * (1 - yy / rh) ** 1.42 * (0.68 + 0.3 * np.sin(yy * 0.92 - i * 0.32 + wav))
    )
    mark(layer, ref, x, y + h * 0.36, (251, 209, 141), strength)


def render(
    background, layer, mark, src, col, i, key, end, y, drift, size, state, fx, offset, x
):
    m, t, enter = state
    h, w = src.shape
    # Match the pixel centre, type size and continuous optical push.
    W0, H0 = round(w * 0.52) + 4, round(h * 0.52) + 4
    ax, ay = round(x - W0 / 2) + W0 / 2, round(y - H0 / 2) + H0 / 2
    k = 1 + drift * (min(1, (i - key) / min(142, end - key)) - 0.5)
    lower = fx["reverse"]
    # Local focus changes over depth. No displacement or synthetic tracking at rest.
    sign = 1 if enter else -1
    depth = 1 - sm(t, 0, 1)
    mask = np.zeros((H0 + 238, W), np.uint8)
    top = round(ay - mask.shape[0] / 2)
    n = 0
    for a, b in parts(h, w, src.max(0).tobytes()):
        mid = (a + b) / 2
        u = (mid - w / 2) / (w - 108)
        across = u + 0.5
        if m == "touch":
            lag = 0.41 * across if not lower else 0.37 * (1 - across)
            if not enter:
                lag = 0.30 * (1 - across)
            zoom = 0.041
            expand = 0.090
            dy = 42 if lower else -42
            tilt = 0.075
            dx = 0
        elif m == "clasp":
            lag = 0.39 * (1 - across if lower else across)
            zoom = -0.065
            expand = 0.078
            dy = 16
            tilt = 0.075 if lower else -0.075
            dx = 38 if lower else -38
        elif m == "arch":
            lag = 0.39 * abs(u) * 2 if enter else 0.33 * (1 - abs(u) * 2)
            zoom = -0.16 if enter else 0.115
            expand = 0.31 if enter else 0.057
            dy = 57 if enter else 71
            tilt = 0
            dx = 0
            if lower:
                zoom *= 0.62
                dy *= 0.52
                expand *= 0.46
        elif m == "silk":
            lag = 0.14 * across
            zoom = -0.05
            expand = 0.02
            dy = 25
            tilt = -0.045
            dx = -12
        elif m == "garden":
            lag = 0.45 * (1 - across) if enter else 0.31 * across
            zoom = -0.10
            expand = 0.09
            dy = 76
            tilt = -0.042
            dx = 0
        else:
            lag = 0.10 + 0.084 * math.sin(5 * u + 0.5)
            zoom = -0.02 if m == "lamp" else 0.064
            expand = 0.04
            dy = 52 if enter else -48
            tilt = 0.026
            dx = 0
        if m == "touch" and not enter:
            dy = 24
        if m == "clasp" and enter and not lower:
            dy = -17
        # Stagger depth of field while keeping adjacent glyphs on a common moving plane.
        travel = sm(t, lag * 0.48, 0.96)
        opacity = sm(t, lag * 0.82, 0.58 + lag * 0.47)
        if m in ("silk", "lamp", "pool"):
            opacity = sm(t, 0, 0.42)
        if opacity < 0.001:
            continue
        out = 1 - travel
        z = k * (1 + zoom * depth + tilt * u * depth)
        spacing = k * (1 + (zoom + expand) * depth)
        px = ax + (mid - w / 2) * 0.5 * spacing + dx * depth * sign
        py = ay + dy * out * sign
        if m == "arch":
            py += depth * abs(u) * 38
        if m == "silk":
            py -= depth * u * 20
        if m in ("lamp", "pool"):
            py += out * 9 * math.sin(5 * u - i * 0.094)
        focus = {
            "arch": 10,
            "touch": 6,
            "clasp": 6,
            "garden": 3.5,
            "silk": 2,
            "lamp": 3,
            "pool": 4,
        }[m]
        blur = (1 - sm(t, lag * 0.70, 0.65 + 0.20 * lag)) * focus
        # Project each group from its own virtual focal distance.
        bdr = int(math.ceil(3 * blur)) + 5
        rx = max(0, int(px - (b - a) * 0.25 * z) - bdr)
        ry = max(0, int(py - top - (h - 108) * 0.25 * z) - bdr)
        ex = min(W, int(px + (b - a) * 0.25 * z) + bdr + 1)
        ey = min(mask.shape[0], int(py - top + (h - 108) * 0.25 * z) + bdr + 1)
        if ex <= rx or ey <= ry:
            continue
        trans = np.float32(
            [
                [0.5 * z, 0, px - rx - 0.25 * z * (b - a)],
                [0, 0.5 * z, py - top - ry - 0.25 * z * h],
            ]
        )
        tile = cv.warpAffine(
            src[:, a:b], trans, (ex - rx, ey - ry), flags=cv.INTER_CUBIC
        )
        if blur > 0.28:
            tile = cv.GaussianBlur(tile, (0, 0), blur, borderType=cv.BORDER_CONSTANT)
        roi = mask[ry:ey, rx:ex]
        cv.addWeighted(roi, 1.0, tile, opacity * (1 + 0.115 * blur), 0, dst=roi)
        n += 1
    if not n:
        return
    bounds = cv.boundingRect(mask)
    x0, y0, tw, th = bounds
    x0 = max(0, x0 - 30)
    y0 = max(0, y0 - 30)
    mask = mask[y0 : y0 + th + 60, x0 : x0 + tw + 60]
    x = x0 + mask.shape[1] * 0.5
    loc = top + y0 + mask.shape[0] * 0.5
    if size < 72:
        mask = cv.addWeighted(
            mask, 0.84, cv.dilate(mask, np.ones((3, 3), np.uint8)), 0.16, 0
        )
    # Expose the type along the moving specular highlight.
    if m == "silk":
        yy, xx = np.ogrid[: mask.shape[0], : mask.shape[1]]
        xx = xx.astype("float32") + x0
        yy = yy.astype("float32") + top + y0
        if enter:
            if "reveal" in fx:
                edge = fx["reveal"][offset]
            else:
                edge = -53 + 1220 * soft(t * 1.12)
            band = edge - xx - 0.40 * (yy - y)
        else:
            band = xx - 1100 + 1390 * soft(t) + 0.6 * (yy - y)
        reveal = soft((band + 105) / 183)
        mask = np.uint8(mask * reveal)
        halo = np.uint8(mask * np.exp(-(((band - 48) / 79) ** 2)))
        mark(layer, cv.GaussianBlur(halo, (0, 0), 12), x, loc, (255, 180, 75), 0.98)
    if m in ("lamp", "pool"):
        yy, xx = np.mgrid[0 : mask.shape[0], 0 : mask.shape[1]].astype("float32")
        surface = yy + top + y0 - y
        waves = (
            np.sin(0.016 * xx - 0.18 * i) * 3.2 + np.sin(0.047 * xx + 0.095 * i) * 1.8
        )
        amount = 1 - sm(t, 0.18, 0.76)
        mask = cv.remap(
            mask, xx + amount * waves * 0.63, yy + amount * waves, cv.INTER_CUBIC
        )
        mask = np.uint8(mask * soft((121 * sm(t, 0, 0.79) - 44 - surface + waves) / 36))
    if m in ("lamp", "pool") and lower:
        # Move from reflected light to the focused type, with the opposite move on exit.
        ripple(layer, mark, mask, x, loc, i, 0.92 * gate(t, 0, 1, 0.27))
    print_light(layer, mark, mask, x, loc, col, fx["shadow"][offset])
    # Catch the edge light as the letters enter or leave the focal plane.
    energy = gate(t, 0, 1, 0.34)
    phase = sm(t, 0.15, 0.97)
    yy, xx = np.ogrid[: mask.shape[0], : mask.shape[1]]
    xx = (xx.astype("float32") + x0 - ax) / max(1, (w - 108) * 0.5)
    yy = yy.astype("float32") + top + y0 - ay
    coord = xx
    if m == "arch":
        coord = abs(xx) * 2 - 0.5
    if m == "touch" and lower:
        coord = -xx
    if m == "garden" or (m == "clasp" and lower):
        coord = -xx
    if m == "silk":
        coord = coord + yy * 0.001
    band = energy * np.exp(-np.square((coord - (1.4 * phase - 0.7)) / 0.164))
    light = np.uint8(mask * band)
    if m == "silk" and enter:
        light = halo
    if m in ("lamp", "pool", "silk", "garden"):
        # Local highlights depend on the actual frame's moving light.
        im = background[top + y0 : top + y0 + mask.shape[0], x0 : x0 + mask.shape[1]]
        amb = cv.resize(
            cv.cvtColor(im, cv.COLOR_BGR2GRAY), (32, 6), interpolation=cv.INTER_AREA
        )
        light = cv.multiply(
            light,
            0.77
            + cv.resize(amb.astype("float32"), (mask.shape[1], mask.shape[0])) / 250.0,
            dtype=cv.CV_8U,
        )
    mark(layer, cv.GaussianBlur(light, (0, 0), 7), x, loc, (255, 183, 76), 0.75)
    mark(layer, light, x, loc, (255, 238, 189), 0.84)


def print_light(layer, mark, mask, x, loc, col, strength):
    shadow = cv.GaussianBlur(mask, (0, 0), 4.8)
    mark(layer, shadow, x, loc + 2, (27, 9, 6), strength)
    mark(
        layer,
        cv.GaussianBlur(mask, (0, 0), 1.48),
        x,
        loc + 1,
        (31, 11, 6),
        strength * 0.6,
    )
    mark(layer, mask, x, loc, col, 1)


def shade_layer(i, effects):
    layer = np.zeros((H, W, 4), np.uint8)
    for shade in effects.get("shades", []):
        offset = i - shade["start"]
        if not 0 <= offset < len(shade["amount"]):
            continue
        edge = Y * 10 if shade["top"] else (192 - Y) * 10
        t = (edge - shade["centre"]) / shade["width"]
        weight = np.exp(-0.5 * t * t) * (1 - 0.21 * ((X - 54) / 54) ** 6)
        layer[:, :, :3] = (9, 11, 25)
        layer[:, :, 3] = np.maximum(
            layer[:, :, 3],
            cv.resize(np.uint8(255 * shade["amount"][offset] * weight), (W, H)),
        )
    return layer


def title(background, layer, r, src, i, fx):
    start = fx["origin"] if fx else r["start"]
    y, size, drift, end = r["y"], r["size"], r["drift"], r["end"]
    colour = tuple(bytes.fromhex(r["color"][1:]))
    interiors = bool(fx)
    a, b, c, d = [r[k] for k in ("start", "hold", "release", "end")]
    if interiors and (i < b or i > c):
        state = (r["motion"], (i - a) / (b - a) if i < b else (d - i) / (d - c), i < b)
        render(
            background,
            layer,
            mark,
            src,
            colour,
            i,
            start,
            end,
            y,
            drift,
            size,
            state,
            fx,
            i - a,
            r["x"],
        )
        return
    f = sm(i, a, b) if i < b else 1.0
    bye = sm(i, c, d) if i > c else 0.0
    if f * (1 - bye) < 0.001:
        return
    q = min(1, (i - start) / min(142, end - start))
    h, w = src.shape
    k = 1 + drift * (q - 0.5)
    # A gradual focus pull that resolves across the words.
    dim = (int(round(w * 0.52)) + 4, int(round(h * 0.52)) + 4)
    transform = np.float32(
        [
            [0.5 * k, 0, dim[0] * 0.5 - w * 0.25 * k],
            [0, 0.5 * k, dim[1] * 0.5 - h * 0.25 * k],
        ]
    )
    mask = cv.warpAffine(src, transform, dim, flags=cv.INTER_CUBIC)
    blur = (3.3 * (1 - f) + 2 * bye) if interiors else 7 * (1 - f) + 3.5 * bye
    if blur > 0.22:
        mask = cv.GaussianBlur(mask, (0, 0), blur)
    if f < 1 or bye > 0:
        edge = np.linspace(0, 1, dim[0], dtype=np.float32)
        weight = np.clip(f * 1.45 - 0.45 * edge, 0, 1) * np.clip(
            (1 - bye) * 1.25 - 0.25 * (1 - edge), 0, 1
        )
        mask = np.uint8(mask * weight[None, :])
    x = r["x"]
    loc = y + 5 * (1 - f) - 4 * bye
    if interiors:
        if size < 72:
            mask = cv.addWeighted(
                mask, 0.84, cv.dilate(mask, np.ones((3, 3), np.uint8)), 0.16, 0
            )
        print_light(layer, mark, mask, x, loc, colour, fx["shadow"][i - a])
    else:
        mark(layer, mask, x, loc, colour, 1)


def engrave(layer, alpha, matrix):
    m = np.array(matrix, dtype="float64").reshape(2, 3)
    L = cv.GaussianBlur(alpha, (5, 5), 0.88)
    edge = cv.Sobel(L, cv.CV_32F, 0, 1) + 0.45 * cv.Sobel(L, cv.CV_32F, 1, 0)
    shade = np.roll(L, 3, axis=0) * 0.73 * (1 - alpha)
    opacity = shade + alpha
    gold = (
        np.array([131, 205, 248])
        + (26 * np.cos(np.arange(370)[:, None] / 24) + edge * 24)[:, :, None]
    )
    stamp = np.dstack(
        [
            gold * alpha[:, :, None] / np.maximum(0.0001, opacity[:, :, None]),
            opacity * 255,
        ]
    )
    stamp = np.uint8(np.clip(stamp, 0, 255))
    tile = cv.warpAffine(stamp, m, (W, H))
    present = tile[:, :, 3] > 0
    layer[present] = tile[present]
