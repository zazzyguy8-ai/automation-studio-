#!/usr/bin/env bash
# Install the 3D animation toolchain. No paid service, no GPU, no licence.
#
# Blender ships on PyPI as `bpy`, a full Blender with its Python API. That
# matters here because download.blender.org is not on this environment's
# allowlist but PyPI is, so this is the route that works without asking
# anyone to change network settings.
set -euo pipefail

VENV="${1:-$HOME/.blenderenv}"

# bpy publishes one wheel per Python minor version. 5.3.1 is cp313 only;
# python3.12 has no wheel at all. Check before changing this.
PY=python3.13
command -v $PY >/dev/null || { echo "need $PY"; exit 1; }

echo "==> system libraries"
apt-get update -qq
# libEGL/Mesa are only needed if you ever want EEVEE. Cycles does not use
# them. Installed anyway because without libEGL.so.1 bpy prints an alarming
# error on import even when it then renders fine.
apt-get install -y -qq libegl1 libegl-mesa0 libgl1-mesa-dri libglx-mesa0 \
    libgbm1 mesa-vulkan-drivers libvulkan1

echo "==> blender $VENV"
$PY -m venv "$VENV"
"$VENV/bin/pip" install --quiet --upgrade pip
"$VENV/bin/pip" install --quiet bpy
"$VENV/bin/python" -c "import bpy; print('blender', bpy.app.version_string)"

echo
echo "render with:  $VENV/bin/python demo.py /tmp/anim3d still"
