import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any, Optional
from sqlalchemy import (
    create_engine, Column, Integer, String, Text, Float, ForeignKey
)
from sqlalchemy.orm import declarative_base, relationship, sessionmaker
from config import DATA_DIR, SNAPSHOT_DIR

DB_PATH = DATA_DIR / "basa_hollywood_8k.db"
engine = create_engine(f"sqlite:///{DB_PATH}", echo=False, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()


class ProjectModel(Base):
    __tablename__ = "projects"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    studio_line = Column(String(4), default="B")
    format_type = Column(String(64), default="Película")
    visual_style = Column(String(120), default="Cine Fotorrealista IMAX 70mm")
    aspect_ratio = Column(String(16), default="16:9")
    lut_profile = Column(String(64), default="Hollywood Teal & Gold")
    dubbing_lang = Column(String(16), default="es")
    synopsis = Column(Text, default="")
    updated_at = Column(String(64), default=lambda: datetime.now(timezone.utc).isoformat())

    characters = relationship("CharacterModel", back_populates="project", cascade="all, delete-orphan")
    scenes = relationship("SceneModel", back_populates="project", cascade="all, delete-orphan")


class CharacterModel(Base):
    __tablename__ = "characters"
    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    name = Column(String(120), nullable=False)
    role = Column(String(120), default="Protagonista")
    appearance = Column(Text, default="")
    wardrobe = Column(Text, default="")
    voice_profile = Column(String(120), default="Barítono Cinematográfico")
    seed_lock = Column(Integer, default=777101)
    ref_image_path = Column(Text, default="")
    project = relationship("ProjectModel", back_populates="characters")


class SceneModel(Base):
    __tablename__ = "scenes"
    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    chapter_num = Column(Integer, default=1)
    shot_order = Column(Integer, default=1)
    title = Column(String(200), default="Escena")
    location = Column(String(200), default="Estudio BASA")
    camera_lens = Column(String(64), default="35mm Anamórfico")
    camera_move = Column(String(64), default="Travelling Frontal")
    lighting = Column(String(120), default="Hora Dorada Volumétrica")
    dialogue = Column(Text, default="")
    speaker_name = Column(String(120), default="Protagonista")
    visual_prompt = Column(Text, default="")
    music_mood = Column(String(120), default="Orquesta Sinfónica Épica")
    duration_sec = Column(Float, default=4.0)
    clip_path = Column(Text, default="")
    status = Column(String(32), default="Pendiente")
    project = relationship("ProjectModel", back_populates="scenes")


def init_db():
    Base.metadata.create_all(bind=engine)


def sync_snapshot_json(db_session, project_id: int) -> Optional[Path]:
    proj = db_session.query(ProjectModel).filter(ProjectModel.id == project_id).first()
    if not proj:
        return None
    payload: Dict[str, Any] = {
        "id": proj.id,
        "title": proj.title,
        "studio_line": proj.studio_line,
        "format_type": proj.format_type,
        "visual_style": proj.visual_style,
        "aspect_ratio": proj.aspect_ratio,
        "lut_profile": proj.lut_profile,
        "dubbing_lang": proj.dubbing_lang,
        "synopsis": proj.synopsis,
        "updated_at": proj.updated_at,
        "characters": [
            {
                "id": c.id, "name": c.name, "role": c.role,
                "appearance": c.appearance, "wardrobe": c.wardrobe,
                "voice_profile": c.voice_profile, "seed_lock": c.seed_lock,
            }
            for c in proj.characters
        ],
        "scenes": [
            {
                "id": s.id, "chapter_num": s.chapter_num, "shot_order": s.shot_order,
                "title": s.title, "camera_lens": s.camera_lens, "camera_move": s.camera_move,
                "dialogue": s.dialogue, "speaker_name": s.speaker_name,
                "visual_prompt": s.visual_prompt, "music_mood": s.music_mood,
                "duration_sec": s.duration_sec, "status": s.status,
            }
            for s in sorted(proj.scenes, key=lambda x: (x.chapter_num, x.shot_order))
        ],
    }
    snap_path = SNAPSHOT_DIR / f"proyecto_{project_id}_autosave.json"
    snap_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    return snap_path
