import subprocess
from pathlib import Path

LUTS = {
    "Hollywood Teal & Gold": "eq=contrast=1.12:saturation=1.18",
    "Noir Dramático": "eq=contrast=1.28:saturation=0.22",
    "Anime Vibrante": "eq=contrast=1.14:saturation=1.40",
}


def upscale_to_8k_uhd(input_mp4: Path, output_mp4: Path, lut_name: str = "Hollywood Teal & Gold") -> Path:
    """Escala maestro a 8K UHD (7680x4320) usando filtro Lanczos de alta precisión y LUT cinematográfico."""
    lut = LUTS.get(lut_name, LUTS["Hollywood Teal & Gold"])
    subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(input_mp4),
            "-vf", f"scale=7680:4320:flags=lanczos,{lut}",
            "-c:v", "libx264", "-preset", "ultrafast", "-crf", "24",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
            str(output_mp4),
        ],
        check=True,
    )
    return output_mp4
