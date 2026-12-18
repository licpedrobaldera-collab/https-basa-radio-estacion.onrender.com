import streamlit as st
from database import init_db, SessionLocal, ProjectModel, SceneModel, sync_snapshot_json
from ai_director import build_showrunner_bible
from character_vault import create_locked_character
from video_audio_engine import render_scene_clip
from upscaler_8k import upscale_to_8k_uhd
from config import EXPORTS_DIR

init_db()
st.set_page_config(page_title="BASA HOLLYWOOD ULTRA 8K STUDIO", layout="wide")
st.markdown(
    "<style>.stApp{background:#090b0e;color:#f8fafc;} h1,h2{color:#FFD700;}</style>",
    unsafe_allow_html=True,
)
st.title("🎬 BASA HOLLYWOOD ULTRA 8K STUDIO — EDICIÓN LOCAL PYTHON")

db = SessionLocal()
projects = db.query(ProjectModel).all()
if not projects:
    p = ProjectModel(title="EL FORENSE: CÓDIGO EN 8K", format_type="Película")
    db.add(p)
    db.commit()
    db.refresh(p)
    projects = [p]

sel = st.sidebar.selectbox("Proyecto Activo", projects, format_func=lambda x: f"#{x.id} · {x.title} ({x.format_type})")
tabs = st.tabs(["1. Guionista IA", "2. Reparto Lock", "3. Timeline & Render 8K", "4. Exportar Master"])

with tabs[0]:
    idea = st.text_area("Premisa Cinematográfica", sel.synopsis or "Superproducción 8K desde Santo Domingo")
    fmt = st.selectbox("Formato", ["Película", "Serie", "Telenovela", "Muñequitos 2D/3D/Anime"])
    if st.button("Generar Biblia y Tomas IA"):
        plan = build_showrunner_bible(sel.title, idea, fmt)
        sel.synopsis = plan["synopsis"]
        db.commit()
        for ch in plan["characters"]:
            create_locked_character(db, sel.id, ch["name"], ch["role"], ch["appearance"], ch["wardrobe"])
        for sc in plan["scenes"]:
            db.add(SceneModel(project_id=sel.id, **sc))
        db.commit()
        sync_snapshot_json(db, sel.id)
        st.success("Biblia, reparto y tomas generados en SQLite + JSON!")

with tabs[1]:
    for c in sel.characters:
        st.write(f"**{c.name}** ({c.role}) · SeedLock: `{c.seed_lock}` — {c.appearance}")

with tabs[2]:
    for sc in sel.scenes:
        col1, col2 = st.columns([3, 1])
        col1.write(f"**Cap {sc.chapter_num} Toma {sc.shot_order}**: {sc.title} ({sc.camera_lens} · {sc.camera_move})")
        if col2.button("Renderizar Toma", key=f"r_{sc.id}"):
            clip = render_scene_clip(sc, sel.title)
            sc.clip_path = str(clip)
            sc.status = "Renderizado"
            db.commit()
            sync_snapshot_json(db, sel.id)
            st.video(str(clip))

with tabs[3]:
    if st.button("Escalar primera toma a 8K UHD (7680x4320)"):
        ready = [s for s in sel.scenes if s.clip_path]
        if ready:
            out_8k = EXPORTS_DIR / f"proyecto_{sel.id}_8K_UHD.mp4"
            upscale_to_8k_uhd(ready[0].clip_path, out_8k, sel.lut_profile)
            st.success(f"Master 8K generado en: {out_8k}")
        else:
            st.warning("Renderiza al menos una toma primero.")
