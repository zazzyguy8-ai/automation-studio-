"""Build one shot and render it, to check the look before spending frames."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import stage, engine
from lib.rig import Character

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/anim3d"
MODE = sys.argv[2] if len(sys.argv) > 2 else "still"

stage.reset()
stage.sky()
stage.ground()
for i, (x, y) in enumerate(((-6.2, 5.0), (7.4, 8.0), (-11.0, 14.0), (12.0, 18.0))):
    stage.tree(x, y, seed=i, scale=1.0 + 0.2 * i)
for i, (x, y, z) in enumerate(((-7, 26, 11), (9, 30, 13), (0, 34, 15.5))):
    stage.cloud(x, y, z, seed=i, scale=1.3)

a = Character("alex", palette="alex")
a.place(x=-0.95, y=0.0, facing=14)
a.pose(shoulderL=-24, shoulderR=16, hipL=10, hipR=-8, neck=-4, turn=-10)

b = Character("steve", palette="steve")
b.place(x=0.95, y=0.35, facing=-18)
b.pose(shoulderL=28, shoulderR=-12, hipL=-6, hipR=9, neck=-2, turn=12)

cam, tgt = stage.camera((0.0, -9.2, 2.45), look_at=(0, 0, 1.15), lens=40)

engine.configure(1080, 1920, fps=30, samples=1)
os.makedirs(OUT, exist_ok=True)

if MODE == "still":
    dt = engine.render_still(os.path.join(OUT, "still.png"))
    print(f"still rendered in {dt:.2f}s -> {OUT}/still.png")
else:
    fps, secs = 30, 4
    n = fps * secs
    a.walk(1, n, fps, steps_per_second=1.5)
    for f in range(1, n + 1):
        t = (f - 1) / fps
        b.pose(shoulderL=28 + 10 * math.sin(2 * math.pi * 0.7 * t),
               shoulderR=-12 - 8 * math.sin(2 * math.pi * 0.7 * t),
               neck=-2 + 5 * math.sin(2 * math.pi * 0.5 * t), turn=12)
        b.key(f)
        cam.location = (0.0 + 0.45 * math.sin(2 * math.pi * 0.18 * t),
                        -9.2 + 1.2 * t / secs, 2.45)
        cam.keyframe_insert("location", frame=f)
    dt, got = engine.render_frames(os.path.join(OUT, "frames"), 1, n)
    print(f"{got} frames in {dt:.1f}s = {dt/max(got,1):.3f}s/frame")
    engine.encode(os.path.join(OUT, "frames"), os.path.join(OUT, "demo.mp4"), fps)
    print(f"-> {OUT}/demo.mp4")
