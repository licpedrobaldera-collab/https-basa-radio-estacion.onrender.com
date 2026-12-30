import json
from typing import Dict, Any
from config import CONFIG


def build_showrunner_bible(
    title: str,
    idea: str,
    format_type: str = "Película",
    visual_style: str = "Cine Fotorrealista IMAX 70mm",
    chapters: int = 1,
    shots_per_chapter: int = 4,
) -> Dict[str, Any]:
    """Genera biblia de producción, reparto y guion plano por plano (Gemini si está activo + fallback determinístico)."""
    if CONFIG.gemini_api_key:
        try:
            from google import genai
            client = genai.Client(api_key=CONFIG.gemini_api_key)
            prompt = (
                f"Director Hollywood 8K. Crea JSON con synopsis, characters y scenes ({chapters}x{shots_per_chapter}) "
                f"para '{title}', formato {format_type}, estilo {visual_style}, premisa: {idea}."
            )
            for model_id in ("gemini-3.5-flash-lite", "gemini-helium", "gemini-4-hydrogen"):
                try:
                    ix = client.interactions.create(
                        model=model_id,
                        input=prompt,
                        generation_config={"thinking_level": "minimal" if model_id == "gemini-3.5-flash-lite" else "low"},
                        response_format={"type": "text", "mime_type": "application/json"},
                        store=False,
                    )
                    data = json.loads(ix.output_text or "{}")
                    if isinstance(data, dict) and data.get("scenes"):
                        return data
                except Exception:
                    continue
        except Exception:
            pass

    characters = [
        {
            "name": "Lic. Alejandro Baldera",
            "role": "Protagonista",
            "appearance": "Porte elegante cinematográfico, barba perfilada",
            "wardrobe": "Saco negro y camisa dorada BASA",
            "voice_profile": "Barítono Cinematográfico",
            "seed_lock": 777101,
        },
        {
            "name": "Valeria Mendoza",
            "role": "Coprotagonista",
            "appearance": "Mirada intensa, cabello ondulado oscuro",
            "wardrobe": "Traje esmeralda alta costura",
            "voice_profile": "Soprano Dramática",
            "seed_lock": 777202,
        },
    ]

    lenses = ["24mm Gran Angular IMAX", "35mm Anamórfico", "50mm Cine Prime", "85mm Retrato Bokeh"]
    moves = ["Travelling Frontal", "Dolly In Lento", "Drone 360 Aéreo", "Orbit 180 Tensión"]
    scenes = []
    idx = 1
    for ch in range(1, chapters + 1):
        for sh in range(1, shots_per_chapter + 1):
            sp = characters[(sh - 1) % len(characters)]
            scenes.append({
                "chapter_num": ch,
                "shot_order": idx,
                "title": f"Cap {ch} · Toma {sh}",
                "location": "Estudio BASA Internacional 8K",
                "camera_lens": lenses[(ch + sh) % len(lenses)],
                "camera_move": moves[(ch + sh) % len(moves)],
                "lighting": "Hollywood Teal & Gold Volumétrico",
                "dialogue": f"[{format_type}] {idea[:72]} — transmisión en marcha.",
                "speaker_name": sp["name"],
                "visual_prompt": f"{visual_style}, {lenses[(ch+sh)%len(lenses)]}, {sp['name']}, {idea}, 8K UHD",
                "music_mood": "Orquesta Sinfónica Épica",
                "duration_sec": 4.0,
            })
            idx += 1

    return {
        "synopsis": f"{format_type} en {visual_style}: {idea}. Dirección: Lic. Pedro Baldera.",
        "characters": characters,
        "scenes": scenes,
    }
