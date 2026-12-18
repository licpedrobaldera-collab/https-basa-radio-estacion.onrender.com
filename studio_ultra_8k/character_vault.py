import random
from pathlib import Path
from typing import Optional
from database import CharacterModel, sync_snapshot_json


def create_locked_character(
    db_session,
    project_id: int,
    name: str,
    role: str,
    appearance: str,
    wardrobe: str,
    voice_profile: str = "Barítono Cinematográfico",
    seed_lock: Optional[int] = None,
    ref_image_path: str = "",
) -> CharacterModel:
    char = CharacterModel(
        project_id=project_id,
        name=name,
        role=role,
        appearance=appearance,
        wardrobe=wardrobe,
        voice_profile=voice_profile,
        seed_lock=seed_lock or random.randint(100000, 999999),
        ref_image_path=ref_image_path,
    )
    db_session.add(char)
    db_session.commit()
    db_session.refresh(char)
    sync_snapshot_json(db_session, project_id)
    return char


def attach_reference_image(db_session, char_id: int, image_bytes: bytes, dest_dir: Path, ext: str = "png") -> str:
    dest_dir.mkdir(parents=True, exist_ok=True)
    out_file = dest_dir / f"char_{char_id}.{ext}"
    out_file.write_bytes(image_bytes)
    char = db_session.query(CharacterModel).filter(CharacterModel.id == char_id).first()
    if char:
        char.ref_image_path = str(out_file)
        db_session.commit()
        sync_snapshot_json(db_session, char.project_id)
    return str(out_file)
