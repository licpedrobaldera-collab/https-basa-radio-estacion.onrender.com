import subprocess
import numpy as np
from pathlib import Path
from scipy.io.wavfile import write as wav_write
from PIL import Image, ImageDraw
from config import MEDIA_DIR


def synthesize_incidental_score(out_wav: Path, duration_sec: float = 4.0, mood: str = "Orquesta"):
    sr = 48000
    t = np.linspace(0, duration_sec, int(sr * duration_sec), endpoint=False)
    base_freq = 110.0 if "Tensión" in mood else 146.83 if "Aventura" in mood else 130.81
    pad = (
        0.32 * np.sin(2 * np.pi * base_freq * t)
        + 0.22 * np.sin(2 * np.pi * (base_freq * 1.5) * t)
        + 0.14 * np.sin(2 * np.pi * (base_freq * 2.0) * t)
    )
    envelope = np.minimum(1.0, t / 0.25) * np.minimum(1.0, (duration_sec - t) / 0.25)
    stereo = np.stack([pad * envelope, pad * envelope * 0.95], axis=1)
    pcm = np.int16(np.clip(stereo, -0.95, 0.95) * 32767)
    wav_write(str(out_wav), sr, pcm)


def render_scene_clip(scene, project_title: str) -> Path:
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    frame_png = MEDIA_DIR / f"frame_{scene.project_id}_{scene.id}.png"
    audio_wav = MEDIA_DIR / f"score_{scene.project_id}_{scene.id}.wav"
    out_mp4 = MEDIA_DIR / f"clip_{scene.project_id}_{scene.id}.mp4"

    img = Image.new("RGB", (1280, 720), color=(9, 11, 14))
    draw = ImageDraw.Draw(img)
    draw.rectangle([(20, 20), (1260, 700)], outline=(255, 215, 0), width=3)
    draw.text((48, 48), f"BASA HOLLYWOOD 8K · {project_title} · {scene.title}", fill=(255, 215, 0))
    draw.text((48, 92), f"Optica: {scene.camera_lens} | Camara: {scene.camera_move}", fill=(72, 225, 235))
    draw.text((48, 620), f"{scene.speaker_name}: {scene.dialogue[:85]}", fill=(255, 255, 255))
    img.save(frame_png)

    dur = max(2.0, float(scene.duration_sec or 4.0))
    synthesize_incidental_score(audio_wav, dur, scene.music_mood)

    subprocess.run(
        [
            "ffmpeg", "-y", "-loop", "1", "-i", str(frame_png),
            "-i", str(audio_wav), "-t", str(dur),
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
            "-shortest", str(out_mp4),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return out_mp4
