import os
from dataclasses import dataclass
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MEDIA_DIR = DATA_DIR / "media"
SNAPSHOT_DIR = DATA_DIR / "snapshots"
EXPORTS_DIR = DATA_DIR / "exports"

for d in (DATA_DIR, MEDIA_DIR, SNAPSHOT_DIR, EXPORTS_DIR):
    d.mkdir(parents=True, exist_ok=True)


@dataclass
class StudioConfig:
    studio_name: str = "BASA HOLLYWOOD ULTRA 8K STUDIO"
    brand_owner: str = "Lic. Pedro Baldera · BASA AUDIO VISIÓN INTERNACIONAL"
    default_resolution: tuple = (7680, 4320)
    fps: int = 24
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    veo_api_url: str = os.getenv("VEO_API_URL", "")
    kling_api_url: str = os.getenv("KLING_API_URL", "")
    runway_api_url: str = os.getenv("RUNWAY_API_URL", "")
    comfyui_server_url: str = os.getenv("COMFYUI_SERVER_URL", "http://127.0.0.1:8188")


CONFIG = StudioConfig()
