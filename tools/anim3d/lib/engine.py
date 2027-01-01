"""Render settings, measured on this container rather than guessed.

4 CPU cores, no GPU.  EEVEE needs a GL/Vulkan context; with software Mesa it
works but costs ~60 s a frame, so it is not used.  Cycles with zero bounces
and one sample is the fast path, and it is exact rather than noisy because
lib/cel.py removes every stochastic term from the shaders.

    1080x1920  1 sample  0 bounces   0.36 s/frame
     576x1024  1 sample  0 bounces   0.10 s/frame
    1080x1920 16 samples 2 bounces   4.03 s/frame   (real lighting, for contrast)
"""
import os, subprocess, time, glob
import bpy


def configure(width=1080, height=1920, fps=30, samples=1, transparent=False):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = samples > 1
    sc.cycles.max_bounces = 0
    sc.cycles.diffuse_bounces = 0
    sc.cycles.glossy_bounces = 0
    sc.cycles.transmission_bounces = 0
    sc.cycles.transparent_max_bounces = 8   # the outline hull needs these
    sc.cycles.use_adaptive_sampling = False
    sc.cycles.pixel_filter_type = "BLACKMAN_HARRIS"
    sc.cycles.filter_width = 1.3
    sc.render.resolution_x = width
    sc.render.resolution_y = height
    sc.render.resolution_percentage = 100
    sc.render.fps = fps
    sc.render.film_transparent = transparent
    # Flat cartoon colour needs Standard. AgX/Filmic desaturate and wash out
    # exactly the saturated flats this style is made of.
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    sc.render.image_settings.compression = 15
    return sc


def render_still(path):
    bpy.context.scene.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True)
    return time.time() - t


def render_frames(outdir, f0, f1):
    os.makedirs(outdir, exist_ok=True)
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = f0, f1
    sc.render.filepath = os.path.join(outdir, "f")
    t = time.time()
    bpy.ops.render.render(animation=True)
    dt = time.time() - t
    n = len(glob.glob(os.path.join(outdir, "f*.png")))
    return dt, n


def encode(framedir, out, fps=30, audio=None):
    cmd = ["ffmpeg", "-y", "-framerate", str(fps),
           "-i", os.path.join(framedir, "f%04d.png")]
    if audio:
        cmd += ["-i", audio, "-c:a", "aac", "-b:a", "192k", "-shortest"]
    cmd += ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
            "-preset", "medium", "-movflags", "+faststart", out]
    subprocess.run(cmd, check=True, capture_output=True)
    return out
