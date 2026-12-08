#!/usr/bin/env python3
"""
mg.py - motion graphics builder.

Turns a list of graphic specs into an ASS subtitle track that libass renders
over video. ASS is used (not drawtext) because it gives real keyframed
animation: \\t() tweens, \\move, animated \\clip reveals, letter-spacing,
blur and per-layer alpha.

Canvas is always the final render size, so positions are given as fractions
(0..1) of width/height and survive any aspect ratio.

CLI:  python3 mg.py spec.json 1080 1920 out.ass
"""
import json
import sys
import math

# ---------------------------------------------------------------- utilities

def ass_color(hexstr, alpha=0):
    """#RRGGBB -> &HAABBGGRR  (ASS stores colour as BGR)"""
    h = hexstr.lstrip('#')
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    r, g, b = h[0:2], h[2:4], h[4:6]
    return f"&H{alpha:02X}{b}{g}{r}".upper()


def ts(seconds):
    """seconds -> 0:00:00.00"""
    if seconds < 0:
        seconds = 0.0
    cs = int(round(seconds * 100))
    h, cs = divmod(cs, 360000)
    m, cs = divmod(cs, 6000)
    s, cs = divmod(cs, 100)
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def ms(seconds):
    return int(round(seconds * 1000))


# Anchor -> (ASS alignment number, x fraction, y fraction)
# ASS numpad alignment: 7 8 9 / 4 5 6 / 1 2 3
ANCHORS = {
    "top-left":      (7, 0.085, 0.080),
    "top-center":    (8, 0.500, 0.080),
    "top-right":     (9, 0.915, 0.080),
    "left":          (4, 0.085, 0.500),
    "center":        (5, 0.500, 0.500),
    "right":         (6, 0.915, 0.500),
    "bottom-left":   (1, 0.085, 0.905),
    "bottom-center": (2, 0.500, 0.905),
    "bottom-right":  (3, 0.915, 0.905),
    "lower-center":  (2, 0.500, 0.760),
    "upper-center":  (8, 0.500, 0.240),
}


def resolve_pos(spec, W, H, default="center"):
    """Returns (align, x_px, y_px). 'pos' may be an anchor name or [fx, fy]."""
    pos = spec.get("pos", default)
    align = spec.get("align")
    if isinstance(pos, (list, tuple)):
        fx, fy = float(pos[0]), float(pos[1])
        a = align if align else 5
    else:
        a, fx, fy = ANCHORS.get(pos, ANCHORS[default])
        if align:
            a = align
    # explicit nudges in fractions of the canvas
    fx += float(spec.get("dx", 0.0))
    fy += float(spec.get("dy", 0.0))
    return a, int(round(fx * W)), int(round(fy * H))


class Doc:
    """Accumulates ASS styles and dialogue events."""

    def __init__(self, W, H, theme):
        self.W, self.H = W, H
        self.theme = theme
        self.events = []
        self.warnings = []
        # Every size is authored against a 1080px short edge. Scaling off
        # min(W,H) keeps type the same optical size in 9:16, 1:1 and 16:9;
        # scaling off width would make the 16:9 headline ~1.8x too big.
        self.k = min(W, H) / 1080.0

    def px(self, v):
        return max(1, int(round(v * self.k)))

    def check_width(self, text, size_px, spacing_px, label):
        """Warn when a single line will not fit across the frame.

        A line that overflows is clipped silently by libass - the first and
        last words simply are not there - and that is hard to spot.

        The coefficients are fitted to measured renders, not taken from the
        font metrics: libass does not apply \\fsp at face value, and a
        nominal 30px line with 18px tracking measures 23.8px per character,
        not the 36px the metrics suggest. This is a rough bound for
        catching a line that is wildly too long. It is not a substitute for
        looking at a frame.
        """
        est = len(text) * (size_px * 0.45 + spacing_px * 0.70)
        if est > self.W * 0.92:
            self.warnings.append(
                f"{label}: {len(text)} characters at {size_px}px with "
                f"{spacing_px}px tracking needs about {int(est)}px but the "
                f"frame is {self.W}px - it will be clipped")

    def add(self, layer, start, end, style, text):
        self.events.append((layer, start, end, style, text))

    def styles(self):
        t = self.theme
        disp, body, mono = t["display"], t["body"], t["mono"]
        ink, paper, accent = t["ink"], t["paper"], t["accent"]
        S = []

        def style(name, font, size, primary, outline_col, bold=-1, outline=0,
                  shadow=0, spacing=0, scalex=100, scaley=100, border=1):
            S.append(
                f"Style: {name},{font},{self.px(size)},{primary},{primary},"
                f"{outline_col},&H64000000,{bold},0,0,0,{scalex},{scaley},"
                f"{spacing},0,{border},{outline},{shadow},5,0,0,0,1"
            )

        style("Hero",    disp, 132, ass_color(paper), ass_color(ink), -1, 0, 0, 0)
        style("HeroInk", disp, 132, ass_color(ink),   ass_color(paper), -1, 0, 0, 0)
        style("Sub",     body,  44, ass_color(paper), ass_color(ink),  0, 0, 0, 2)
        style("SubInk",  body,  44, ass_color(ink),   ass_color(paper), 0, 0, 0, 2)
        style("Kicker",  body,  30, ass_color(paper), ass_color(ink), -1, 0, 0, 10)
        style("KickerInk", body, 30, ass_color(ink),  ass_color(paper), -1, 0, 0, 10)
        style("Accent",  disp,  96, ass_color(accent), ass_color(ink), -1, 0, 0, 0)
        style("Price",   disp, 116, ass_color(paper), ass_color(ink), -1, 0, 0, 0)
        style("Was",     body,  52, ass_color(paper), ass_color(ink),  0, 0, 0, 0)
        style("Mono",    mono,  34, ass_color(paper), ass_color(ink),  0, 0, 0, 4)
        style("MonoInk", mono,  34, ass_color(ink),   ass_color(paper), 0, 0, 0, 4)
        style("Shape",   body,  40, ass_color(paper), ass_color(paper), 0, 0, 0, 0)
        style("ShapeInk", body, 40, ass_color(ink),   ass_color(ink),   0, 0, 0, 0)
        style("ShapeAccent", body, 40, ass_color(accent), ass_color(accent), 0, 0, 0, 0)
        style("Badge",   body,  30, ass_color(ink),   ass_color(ink),  -1, 0, 0, 6)
        return S

    def render(self):
        head = [
            "[Script Info]",
            "; generated by mg.py",
            "ScriptType: v4.00+",
            f"PlayResX: {self.W}",
            f"PlayResY: {self.H}",
            "WrapStyle: 2",
            "ScaledBorderAndShadow: yes",
            "YCbCr Matrix: TV.709",
            "",
            "[V4+ Styles]",
            "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, "
            "OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, "
            "ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
            "Alignment, MarginL, MarginR, MarginV, Encoding",
        ]
        head += self.styles()
        head += [
            "",
            "[Events]",
            "Format: Layer, Start, End, Style, Name, MarginL, MarginR, "
            "MarginV, Effect, Text",
        ]
        for layer, start, end, style, text in sorted(self.events, key=lambda e: e[1]):
            head.append(
                f"Dialogue: {layer},{ts(start)},{ts(end)},{style},,0,0,0,,{text}"
            )
        return "\n".join(head) + "\n"


# ---------------------------------------------------------------- primitives
# Every builder takes (doc, g) where g is one graphic spec dict with at least
# {"kind", "t", "dur"}.

def _ink_variant(g, base):
    """Dark type on light footage: style suffix 'Ink' when on_light is true."""
    return base + "Ink" if g.get("on_light") else base


def g_kicker(doc, g):
    """Small uppercase label. Letter-spacing tracks in, then fades."""
    t0, dur = g["t"], g["dur"]
    a, x, y = resolve_pos(g, doc.W, doc.H, "top-left")
    txt = g["text"].upper()
    fin = ms(g.get("fade_in", 0.25))
    fout = ms(g.get("fade_out", 0.35))
    sp_from = doc.px(g.get("track_from", 24))
    sp_to = doc.px(g.get("track_to", 10))
    style = _ink_variant(g, "Kicker")
    size = doc.px(g.get("size", 30))
    doc.check_width(txt, size, sp_from, f"kicker {txt[:24]!r}")
    tags = (f"\\an{a}\\pos({x},{y})\\fs{size}\\fad({fin},{fout})"
            f"\\fsp{sp_from}\\t(0,{ms(min(dur*0.75, 0.9))},0.6,\\fsp{sp_to})")
    doc.add(g.get("layer", 20), t0, t0 + dur, style, "{" + tags + "}" + txt)


def g_hero(doc, g):
    """Big display headline. Lines stagger in: clip-reveal from below + rise."""
    t0, dur = g["t"], g["dur"]
    lines = g.get("lines") or [g.get("text", "")]
    a, x, y = resolve_pos(g, doc.W, doc.H, "center")
    size = doc.px(g.get("size", 132))
    lead = g.get("leading", 1.06)
    step = size * lead
    stagger = g.get("stagger", 0.10)
    rise = doc.px(g.get("rise", 26))
    fin = ms(g.get("fade_in", 0.0))
    fout = ms(g.get("fade_out", 0.35))
    style = _ink_variant(g, "Hero")
    n = len(lines)
    # vertically centre the block on y
    top = y - (step * (n - 1)) / 2.0
    for i, line in enumerate(lines):
        ly = int(round(top + i * step))
        st = t0 + i * stagger
        rvl = g.get("reveal", 0.45)
        # animated clip: band grows downward over the line's bounding box
        cx1, cx2 = 0, doc.W
        cy1 = int(ly - size * 0.95)
        cy2 = int(ly + size * 0.95)
        tags = (
            f"\\an5\\fs{size}\\fsp{doc.px(g.get('track', 0))}"
            f"\\move({x},{ly + rise},{x},{ly},0,{ms(rvl*1.5)})"
            f"\\clip({cx1},{cy1},{cx2},{cy1})"
            f"\\t(0,{ms(rvl)},0.55,\\clip({cx1},{cy1},{cx2},{cy2}))"
            f"\\fad({fin},{fout})"
        )
        doc.check_width(line, size, doc.px(g.get("track", 0)),
                        f"hero line {line[:24]!r}")
        if g.get("blur_in"):
            tags += f"\\blur{doc.px(6)}\\t(0,{ms(rvl)},\\blur0)"
        doc.add(g.get("layer", 22), st, t0 + dur, style,
                "{" + tags + "}" + (line.upper() if g.get("upper", True) else line))


def g_sub(doc, g):
    """Body line. Simple fade + small rise."""
    t0, dur = g["t"], g["dur"]
    a, x, y = resolve_pos(g, doc.W, doc.H, "lower-center")
    size = doc.px(g.get("size", 44))
    rise = doc.px(g.get("rise", 14))
    style = _ink_variant(g, "Sub")
    tags = (f"\\an{a}\\fs{size}\\move({x},{y + rise},{x},{y},0,{ms(0.5)})"
            f"\\fad({ms(g.get('fade_in', 0.3))},{ms(g.get('fade_out', 0.3))})")
    doc.add(g.get("layer", 21), t0, t0 + dur, style, "{" + tags + "}" + g["text"])


def g_rule(doc, g):
    """Hairline that draws itself out from the centre (or from the left)."""
    t0, dur = g["t"], g["dur"]
    a, x, y = resolve_pos(g, doc.W, doc.H, "center")
    wfrac = float(g.get("width", 0.42))
    w = int(wfrac * doc.W)
    th = max(2, doc.px(g.get("thickness", 3)))
    grow = g.get("grow", 0.5)
    col = g.get("color")
    style = "ShapeAccent" if g.get("accent") else _ink_variant(g, "Shape")
    x1, x2 = x - w // 2, x + w // 2
    if g.get("from") == "left":
        x1, x2 = x, x + w
        mid = x1
    else:
        mid = x
    shape = f"{{\\p1}}m {x1} {y - th//2} l {x2} {y - th//2} l {x2} {y + th//2} l {x1} {y + th//2}{{\\p0}}"
    tags = (f"\\an7\\pos(0,0)\\bord0\\shad0"
            f"\\clip({mid},{y - th},{mid},{y + th})"
            f"\\t(0,{ms(grow)},0.6,\\clip({x1},{y - th*4},{x2},{y + th*4}))"
            f"\\fad(0,{ms(g.get('fade_out', 0.3))})")
    if col:
        tags += f"\\1c{ass_color(col)}"
    doc.add(g.get("layer", 19), t0, t0 + dur, style, "{" + tags + "}" + shape)


def g_block(doc, g):
    """Solid or tinted rectangle. Wipes in. Use as a plate behind type."""
    t0, dur = g["t"], g["dur"]
    fx1, fy1, fx2, fy2 = g.get("rect", [0.0, 0.78, 1.0, 1.0])
    x1, y1 = int(fx1 * doc.W), int(fy1 * doc.H)
    x2, y2 = int(fx2 * doc.W), int(fy2 * doc.H)
    alpha = int(round(255 * (1.0 - float(g.get("opacity", 1.0)))))
    col = g.get("color", doc.theme["ink"])
    wipe = g.get("wipe", "up")
    grow = g.get("grow", 0.45)
    if wipe == "up":
        c0 = (x1, y2, x2, y2)
    elif wipe == "down":
        c0 = (x1, y1, x2, y1)
    elif wipe == "right":
        c0 = (x1, y1, x1, y2)
    else:
        c0 = (x2, y1, x2, y2)
    shape = f"{{\\p1}}m {x1} {y1} l {x2} {y1} l {x2} {y2} l {x1} {y2}{{\\p0}}"
    tags = (f"\\an7\\pos(0,0)\\bord0\\shad0\\1c{ass_color(col)}\\1a&H{alpha:02X}&"
            f"\\clip({c0[0]},{c0[1]},{c0[2]},{c0[3]})"
            f"\\t(0,{ms(grow)},0.5,\\clip({x1},{y1},{x2},{y2}))"
            f"\\fad(0,{ms(g.get('fade_out', 0.25))})")
    doc.add(g.get("layer", 10), t0, t0 + dur, "Shape", "{" + tags + "}" + shape)


def g_price(doc, g):
    """Price with optional old price struck through. The strike draws itself."""
    t0, dur = g["t"], g["dur"]
    a, x, y = resolve_pos(g, doc.W, doc.H, "center")
    now = g["now"]
    was = g.get("was")
    size = doc.px(g.get("size", 116))
    style = _ink_variant(g, "Price")
    pop = g.get("pop", 0.32)
    tags = (f"\\an5\\pos({x},{y})\\fs{size}"
            f"\\fscx108\\fscy108\\t(0,{ms(pop)},0.7,\\fscx100\\fscy100)"
            f"\\fad({ms(0.15)},{ms(g.get('fade_out', 0.3))})")
    doc.add(g.get("layer", 23), t0, t0 + dur, style, "{" + tags + "}" + now)
    if was:
        wsize = doc.px(g.get("was_size", 52))
        wy = y - int(size * 0.80)
        wstyle = _ink_variant(g, "Was")
        wtags = (f"\\an5\\pos({x},{wy})\\fs{wsize}\\1a&H50&"
                 f"\\fad({ms(0.1)},{ms(g.get('fade_out', 0.3))})")
        doc.add(g.get("layer", 23), t0, t0 + dur, wstyle,
                "{" + wtags + "}" + was)
        # Strike-through, drawn after the old price lands. Its width is
        # estimated from the character count - Inter's digits advance about
        # 0.40em. Override with strike_width (a fraction of the frame) when
        # the string is mostly spaces or wide glyphs.
        if g.get("strike_width"):
            sw = int(float(g["strike_width"]) * doc.W)
        else:
            sw = int(len(was) * wsize * 0.40)
        th = max(2, doc.px(2))
        sx1, sx2 = x - sw // 2, x + sw // 2
        shape = (f"{{\\p1}}m {sx1} {wy - th} l {sx2} {wy - th} "
                 f"l {sx2} {wy + th} l {sx1} {wy + th}{{\\p0}}")
        stags = (f"\\an7\\pos(0,0)\\bord0\\shad0"
                 f"\\clip({sx1},{wy - th*3},{sx1},{wy + th*3})"
                 f"\\t({ms(0.18)},{ms(0.46)},0.8,"
                 f"\\clip({sx1},{wy - th*3},{sx2},{wy + th*3}))"
                 f"\\fad(0,{ms(g.get('fade_out', 0.3))})")
        doc.add(g.get("layer", 24), t0, t0 + dur,
                "ShapeAccent" if g.get("accent", True) else "Shape",
                "{" + stags + "}" + shape)


def luma(hexstr):
    """Relative luminance 0..1 of #RRGGBB, for picking a contrasting ink."""
    h = hexstr.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def g_badge(doc, g):
    """Pill with short text. Scales in from 0.86."""
    t0, dur = g["t"], g["dur"]
    a, x, y = resolve_pos(g, doc.W, doc.H, "top-right")
    txt = g["text"].upper()
    size = doc.px(g.get("size", 30))
    padx = doc.px(g.get("padx", 26))
    pady = doc.px(g.get("pady", 16))
    w = int(len(txt) * size * 0.72) + padx * 2
    h = size + pady * 2
    col = g.get("color", doc.theme["accent"])
    x1, y1 = x - w // 2, y - h // 2
    x2, y2 = x1 + w, y1 + h
    r = h // 2
    shape = (f"{{\\p1}}m {x1 + r} {y1} l {x2 - r} {y1} "
             f"b {x2} {y1} {x2} {y2} {x2 - r} {y2} l {x1 + r} {y2} "
             f"b {x1} {y2} {x1} {y1} {x1 + r} {y1}{{\\p0}}")
    pt = (f"\\an7\\pos(0,0)\\bord0\\shad0\\1c{ass_color(col)}"
          f"\\org({x},{y})\\fscx86\\fscy86\\t(0,{ms(0.28)},0.7,\\fscx100\\fscy100)"
          f"\\fad({ms(0.12)},{ms(g.get('fade_out', 0.25))})")
    doc.add(g.get("layer", 25), t0, t0 + dur, "Shape", "{" + pt + "}" + shape)
    # text must read against the pill, whatever colour the pill is
    ink = g.get("text_color") or (
        doc.theme["ink"] if luma(col) > 0.45 else doc.theme["paper"])
    tt = (f"\\an5\\pos({x},{y})\\fs{size}\\fsp{doc.px(6)}"
          f"\\1c{ass_color(ink)}"
          f"\\fad({ms(0.18)},{ms(g.get('fade_out', 0.25))})")
    doc.add(g.get("layer", 26), t0, t0 + dur, "Badge", "{" + tt + "}" + txt)


def g_counter(doc, g):
    """Number counting up. One dialogue line per step (cheap and exact)."""
    t0, dur = g["t"], g["dur"]
    a, x, y = resolve_pos(g, doc.W, doc.H, "center")
    start, end = float(g.get("from", 0)), float(g.get("to", 100))
    steps = int(g.get("steps", 24))
    size = doc.px(g.get("size", 116))
    suffix = g.get("suffix", "")
    prefix = g.get("prefix", "")
    dec = int(g.get("decimals", 0))
    ramp = min(float(g.get("ramp", 0.9)), dur * 0.8)
    style = _ink_variant(g, "Price")
    for i in range(steps):
        f = (i + 1) / steps
        # ease-out so it slows into the final number
        e = 1 - (1 - f) ** 2.2
        val = start + (end - start) * e
        s = t0 + ramp * (i / steps)
        en = t0 + ramp * ((i + 1) / steps) if i < steps - 1 else t0 + dur
        label = f"{prefix}{val:.{dec}f}{suffix}"
        tags = f"\\an5\\pos({x},{y})\\fs{size}"
        if i == 0:
            tags += f"\\fad({ms(0.12)},0)"
        if i == steps - 1:
            tags += f"\\fad(0,{ms(g.get('fade_out', 0.3))})"
        doc.add(g.get("layer", 23), s, en, style, "{" + tags + "}" + label)


def g_ticker(doc, g):
    """Marquee strip of repeating text sliding across. Reads as a fashion band."""
    t0, dur = g["t"], g["dur"]
    y = int(float(g.get("y", 0.5)) * doc.H)
    txt = (g["text"].upper() + "   •   ") * int(g.get("repeat", 8))
    size = doc.px(g.get("size", 34))
    speed = float(g.get("speed", 0.55))  # screen widths per second
    dist = int(doc.W * speed * dur)
    x1 = doc.W + doc.W // 2 if g.get("dir", "left") == "left" else -doc.W
    x2 = x1 - dist if g.get("dir", "left") == "left" else x1 + dist
    style = _ink_variant(g, "Mono")
    tags = (f"\\an5\\fs{size}\\fsp{doc.px(8)}"
            f"\\move({x1},{y},{x2},{y},0,{ms(dur)})"
            f"\\fad({ms(0.2)},{ms(0.2)})")
    if g.get("opacity"):
        tags += f"\\1a&H{int(255*(1-float(g['opacity']))):02X}&"
    doc.add(g.get("layer", 18), t0, t0 + dur, style, "{" + tags + "}" + txt)


def g_lower_third(doc, g):
    """Two-line label with a drawn accent rule. Product name + detail."""
    t0, dur = g["t"], g["dur"]
    a, x, y = resolve_pos(g, doc.W, doc.H, "bottom-left")
    title, detail = g.get("title", ""), g.get("detail", "")
    tsize = doc.px(g.get("size", 54))
    dsize = doc.px(g.get("detail_size", 32))
    gap = doc.px(18)
    rule_w = doc.px(g.get("rule", 64))
    th = max(2, doc.px(3))
    ry = y - tsize - gap - dsize - doc.px(22)
    shape = (f"{{\\p1}}m {x} {ry} l {x + rule_w} {ry} "
             f"l {x + rule_w} {ry + th} l {x} {ry + th}{{\\p0}}")
    stags = (f"\\an7\\pos(0,0)\\bord0\\shad0"
             f"\\clip({x},{ry - th*3},{x},{ry + th*3})"
             f"\\t(0,{ms(0.4)},0.7,\\clip({x},{ry - th*3},{x + rule_w},{ry + th*3}))"
             f"\\fad(0,{ms(0.3)})")
    doc.add(g.get("layer", 19), t0, t0 + dur, "ShapeAccent",
            "{" + stags + "}" + shape)
    rise = doc.px(16)
    ttags = (f"\\an1\\fs{tsize}\\move({x},{y - dsize - gap + rise},"
             f"{x},{y - dsize - gap},0,{ms(0.5)})"
             f"\\fad({ms(0.2)},{ms(0.3)})")
    doc.add(g.get("layer", 21), t0 + 0.06, t0 + dur,
            _ink_variant(g, "Hero"), "{" + ttags + "}" + title.upper())
    if detail:
        dtags = (f"\\an1\\fs{dsize}\\fsp{doc.px(4)}"
                 f"\\move({x},{y + rise},{x},{y},0,{ms(0.5)})"
                 f"\\fad({ms(0.25)},{ms(0.3)})")
        doc.add(g.get("layer", 21), t0 + 0.14, t0 + dur,
                _ink_variant(g, "Mono"), "{" + dtags + "}" + detail)


def g_endcard(doc, g):
    """Logotype settles, handle fades under it, hairline above."""
    t0, dur = g["t"], g["dur"]
    a, x, y = resolve_pos(g, doc.W, doc.H, "center")
    logo = g.get("logo_text", "")
    sub = g.get("sub", "")
    size = doc.px(g.get("size", 104))
    style = _ink_variant(g, "Hero")
    tags = (f"\\an5\\pos({x},{y})\\fs{size}"
            f"\\fsp{doc.px(14)}\\t(0,{ms(0.7)},0.5,\\fsp{doc.px(4)})"
            f"\\fad({ms(0.35)},{ms(g.get('fade_out', 0.5))})")
    doc.add(g.get("layer", 24), t0, t0 + dur, style, "{" + tags + "}" + logo.upper())
    if sub:
        ssize = doc.px(g.get("sub_size", 34))
        sy = y + int(size * 0.72)
        stags = (f"\\an5\\pos({x},{sy})\\fs{ssize}\\fsp{doc.px(6)}"
                 f"\\fad({ms(0.5)},{ms(g.get('fade_out', 0.5))})")
        doc.add(g.get("layer", 24), t0 + 0.22, t0 + dur,
                _ink_variant(g, "Mono"), "{" + stags + "}" + sub)


def g_words(doc, g):
    """Kinetic line: words appear one by one on the same baseline."""
    t0, dur = g["t"], g["dur"]
    a, x, y = resolve_pos(g, doc.W, doc.H, "center")
    words = g["text"].split()
    size = doc.px(g.get("size", 92))
    per = float(g.get("per_word", 0.16))
    style = _ink_variant(g, "Hero")
    for i in range(len(words)):
        shown = " ".join(words[:i + 1])
        st = t0 + i * per
        en = t0 + dur if i == len(words) - 1 else t0 + (i + 1) * per
        tags = f"\\an5\\pos({x},{y})\\fs{size}"
        if i == 0:
            tags += f"\\fad({ms(0.1)},0)"
        if i == len(words) - 1:
            tags += f"\\fad(0,{ms(g.get('fade_out', 0.3))})"
        doc.add(g.get("layer", 22), st, en, style,
                "{" + tags + "}" + (shown.upper() if g.get("upper", True) else shown))


def g_bars(doc, g):
    """Two cinematic bars that slide in. Letterbox as a story beat."""
    t0, dur = g["t"], g["dur"]
    hfrac = float(g.get("height", 0.08))
    h = int(hfrac * doc.H)
    col = g.get("color", "#000000")
    grow = g.get("grow", 0.5)
    for y1, y2, c0 in (
        (0, h, (0, 0, doc.W, 0)),
        (doc.H - h, doc.H, (0, doc.H, doc.W, doc.H)),
    ):
        shape = f"{{\\p1}}m 0 {y1} l {doc.W} {y1} l {doc.W} {y2} l 0 {y2}{{\\p0}}"
        tags = (f"\\an7\\pos(0,0)\\bord0\\shad0\\1c{ass_color(col)}"
                f"\\clip({c0[0]},{c0[1]},{c0[2]},{c0[3]})"
                f"\\t(0,{ms(grow)},0.5,\\clip(0,{y1},{doc.W},{y2}))")
        if g.get("fade_out"):
            tags += f"\\fad(0,{ms(g['fade_out'])})"
        doc.add(g.get("layer", 30), t0, t0 + dur, "Shape", "{" + tags + "}" + shape)


def g_flash(doc, g):
    """Single-frame-ish white or black flash. Punctuates a hard cut."""
    t0 = g["t"]
    dur = g.get("dur", 0.10)
    col = g.get("color", "#FFFFFF")
    shape = f"{{\\p1}}m 0 0 l {doc.W} 0 l {doc.W} {doc.H} l 0 {doc.H}{{\\p0}}"
    tags = (f"\\an7\\pos(0,0)\\bord0\\shad0\\1c{ass_color(col)}"
            f"\\fad({ms(dur*0.2)},{ms(dur*0.8)})")
    doc.add(g.get("layer", 40), t0, t0 + dur, "Shape", "{" + tags + "}" + shape)


BUILDERS = {
    "kicker": g_kicker,
    "hero": g_hero,
    "sub": g_sub,
    "rule": g_rule,
    "block": g_block,
    "price": g_price,
    "badge": g_badge,
    "counter": g_counter,
    "ticker": g_ticker,
    "lower_third": g_lower_third,
    "endcard": g_endcard,
    "words": g_words,
    "bars": g_bars,
    "flash": g_flash,
}

DEFAULT_THEME = {
    "display": "Inter Display",
    "body": "Inter",
    "mono": "JetBrains Mono",
    "ink": "#0D0D0D",
    "paper": "#F6F3EE",
    "accent": "#C8553D",
}


def build(spec, W, H):
    theme = dict(DEFAULT_THEME)
    theme.update(spec.get("theme", {}))
    doc = Doc(W, H, theme)
    ratio_key = f"{W}x{H}"
    for g in spec.get("graphics", []):
        if g.get("skip"):
            continue
        only = g.get("only")
        if only and ratio_key not in only and g.get("ratio") not in (None, ratio_key):
            continue
        kind = g.get("kind")
        fn = BUILDERS.get(kind)
        if not fn:
            raise SystemExit(f"mg.py: unknown graphic kind {kind!r}")
        # per-ratio overrides, e.g. {"override": {"1080x1080": {"size": 90}}}
        gg = dict(g)
        gg.update(g.get("override", {}).get(ratio_key, {}))
        fn(doc, gg)
    for w in doc.warnings:
        print(f"  ! {w}")
    return doc.render()


def main():
    if len(sys.argv) != 5:
        print(__doc__)
        raise SystemExit(2)
    spec_path, W, H, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
    with open(spec_path) as fh:
        spec = json.load(fh)
    with open(out, "w") as fh:
        fh.write(build(spec, W, H))
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
