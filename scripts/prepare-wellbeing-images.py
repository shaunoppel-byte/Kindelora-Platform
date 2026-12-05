"""Prepare responsive Wellbeing WebP derivatives without altering original images.

Run from repository root in an environment with Pillow and WebP support:
    python scripts/prepare-wellbeing-images.py
No network access or hosted image transformation service is required.
Review generated images visually before wiring them into production markup.
"""
from pathlib import Path
import json
import sys
try:
    from PIL import Image, ImageOps, features
except ImportError:
    raise SystemExit("Pillow with WebP support is required in the local build environment.")
if not features.check("webp"):
    raise SystemExit("This Pillow build does not support WebP.")
ASSETS=Path("assets")
SOURCES={
    "lake-serenity":"Lavender Lake Sunrise Serenity-5.png",
    "breathe":"Lavender Sunrise Over a Mountain Lake-1.png",
    "sleep":"Moonlit Alpine Lake Reflection-2.png",
    "reset":"Sunlit Forest Path Through Verdant Woods-3.png",
    "meditate":"Ethereal Lotus at Sunset-4.png",
}
OUT=ASSETS/"wellbeing-responsive"
OUT.mkdir(exist_ok=True)
report=[]
for name,source in SOURCES.items():
    path=ASSETS/source
    original=path.stat().st_size
    with Image.open(path) as raw:
        image=ImageOps.exif_transpose(raw).convert("RGB")
        for requested in (720,1200,1648):
            width=min(requested,image.width)
            height=max(1,round(image.height*width/image.width))
            resized=image.resize((width,height),Image.Resampling.LANCZOS)
            target=OUT/f"{name}-{requested}.webp"
            temp=target.with_suffix(".tmp")
            resized.save(temp,format="WEBP",quality=88,method=6)
            size=temp.stat().st_size
            if size>=original:
                temp.unlink()
                raise SystemExit(f"Derivative did not reduce bytes: {target}")
            with Image.open(temp) as checked:
                if checked.size!=(width,height) or checked.format!="WEBP":
                    temp.unlink()
                    raise SystemExit(f"Invalid derivative: {target}")
            temp.replace(target)
            report.append({"source":source,"output":str(target),"width":width,
                           "height":height,"original_bytes":original,
                           "output_bytes":size,"reduction_percent":round(100*(1-size/original),1)})
print(json.dumps(report,indent=2))
