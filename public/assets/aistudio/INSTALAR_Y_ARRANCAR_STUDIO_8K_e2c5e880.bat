@echo off
title BASA HOLLYWOOD ULTRA 8K STUDIO - INSTALADOR Y LANZADOR FULL
color 0B
setlocal enabledelayedexpansion

set "APP_DIR=%~dp0basa_studio_8k_system"
if not exist "%APP_DIR%" mkdir "%APP_DIR%"
cd /d "%APP_DIR%"

echo ============================================================================
echo   BASA HOLLYWOOD ULTRA 8K STUDIO - INSTALACION AUTOMATICA 100/100
echo   Cine | Series | Telenovelas | Munequitos 2D/3D | Escalado 8K UHD
echo ============================================================================
echo.

python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python no esta instalado o no esta en el PATH.
    echo Descargalo desde https://python.org y marca "Add Python to PATH".
    pause
    exit /b 1
)

if not exist "venv" (
    echo [1/4] Creando entorno virtual aislado en %APP_DIR%\venv...
    python -m venv venv
)

call venv\Scripts\activate.bat

echo [2/4] Actualizando pip e instalando librerias de estudio (Streamlit, SQLAlchemy, NumPy, Video 8K)...
python -m pip install --upgrade pip --quiet
pip install streamlit sqlalchemy numpy pandas pillow opencv-python-headless imageio-ffmpeg google-genai pydantic --quiet

echo [3/4] Generando sistema completo en %APP_DIR%\basa_studio_8k_app.py...

python -c "
code = '''import os
import json
import time
import wave
import math
import zipfile
import subprocess
from datetime import datetime
from io import BytesIO
from pathlib import Path

import numpy as np
import pandas as pd
import streamlit as st
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import imageio_ffmpeg

from sqlalchemy import create_engine, Column, Integer, String, Text, Float, DateTime, ForeignKey
from sqlalchemy.orm import declarative_base, sessionmaker, relationship

# ==============================================================================
# CONFIGURACION DE DIRECTORIOS Y BASE DE DATOS (SQLALCHEMY + JSON)
# ==============================================================================
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / \"studio_data\"
MEDIA_DIR = DATA_DIR / \"media\"
EXPORT_DIR = DATA_DIR / \"exports\"
JSON_BACKUP_DIR = DATA_DIR / \"json_snapshots\"

for d in (DATA_DIR, MEDIA_DIR, EXPORT_DIR, JSON_BACKUP_DIR):
    d.mkdir(parents=True, exist_ok=True)

DB_PATH = DATA_DIR / \"basa_studio_8k.db\"
engine = create_engine(f\"sqlite:///{DB_PATH}\", connect_args={\"check_same_thread\": False})
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()

class Project(Base):
    __tablename__ = \"projects\"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    format_type = Column(String(50), default=\"Pelicula\")
    visual_style = Column(String(100), default=\"Cine Fotorrealista IMAX 70mm\")
    aspect_ratio = Column(String(20), default=\"16:9\")
    target_resolution = Column(String(30), default=\"8K UHD (7680x4320)\")
    fps = Column(Integer, default=24)
    synopsis = Column(Text, default=\"\")
    bible_json = Column(Text, default=\"{}\")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    characters = relationship(\"Character\", back_populates=\"project\", cascade=\"all, delete-orphan\")
    scenes = relationship(\"Scene\", back_populates=\"project\", cascade=\"all, delete-orphan\")

class Character(Base):
    __tablename__ = \"characters\"
    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey(\"projects.id\"))
    name = Column(String(120), nullable=False)
    role = Column(String(80), default=\"Protagonista\")
    appearance = Column(Text, default=\"\")
    wardrobe = Column(Text, default=\"\")
    voice_profile = Column(String(100), default=\"Voz Cinematografica Neutra\")
    seed_lock = Column(Integer, default=777100)
    ref_image_path = Column(String(500), default=\"\")

    project = relationship(\"Project\", back_populates=\"characters\")

class Scene(Base):
    __tablename__ = \"scenes\"
    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey(\"projects.id\"))
    chapter_num = Column(Integer, default=1)
    shot_order = Column(Integer, default=1)
    title = Column(String(200), default=\"Escena 1\")
    location = Column(String(200), default=\"Exterior Dia\")
    camera_lens = Column(String(60), default=\"35mm Anamorfico\")
    camera_move = Column(String(60), default=\"Travelling Suave\")
    lighting = Column(String(80), default=\"Hora Dorada Volumetrica\")
    dialogue = Column(Text, default=\"\")
    visual_prompt = Column(Text, default=\"\")
    music_mood = Column(String(80), default=\"Orquesta Epica\")
    duration_sec = Column(Float, default=4.0)
    storyboard_path = Column(String(500), default=\"\")
    clip_path = Column(String(500), default=\"\")
    status = Column(String(40), default=\"Pendiente\")

    project = relationship(\"Project\", back_populates=\"scenes\")

Base.metadata.create_all(bind=engine)

def sync_project_json(db, project_id: int):
    proj = db.query(Project).filter(Project.id == project_id).first()
    if not proj:
        return
    payload = {
        \"id\": proj.id,
        \"title\": proj.title,
        \"format_type\": proj.format_type,
        \"visual_style\": proj.visual_style,
        \"aspect_ratio\": proj.aspect_ratio,
        \"target_resolution\": proj.target_resolution,
        \"fps\": proj.fps,
        \"synopsis\": proj.synopsis,
        \"bible\": json.loads(proj.bible_json or \"{}\"),
        \"updated_at\": datetime.utcnow().isoformat(),
        \"characters\": [
            {
                \"id\": c.id, \"name\": c.name, \"role\": c.role,
                \"appearance\": c.appearance, \"wardrobe\": c.wardrobe,
                \"voice_profile\": c.voice_profile, \"seed_lock\": c.seed_lock
            } for c in proj.characters
        ],
        \"scenes\": [
            {
                \"id\": s.id, \"chapter_num\": s.chapter_num, \"shot_order\": s.shot_order,
                \"title\": s.title, \"location\": s.location, \"camera_lens\": s.camera_lens,
                \"camera_move\": s.camera_move, \"lighting\": s.lighting,
                \"dialogue\": s.dialogue, \"visual_prompt\": s.visual_prompt,
                \"music_mood\": s.music_mood, \"duration_sec\": s.duration_sec,
                \"status\": s.status
            } for s in sorted(proj.scenes, key=lambda x: (x.chapter_num, x.shot_order))
        ]
    }
    snap_file = JSON_BACKUP_DIR / f\"proyecto_{proj.id}_autosave.json\"
    snap_file.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding=\"utf-8\")

# ==============================================================================
# MOTOR IA DE GUION Y DIRECCION (GEMINI API + MOTOR OFFLINE ESTRUCTURADO)
# ==============================================================================
def generate_script_with_ai(title, format_type, visual_style, premise, chapters, shots_per_chap, api_key):
    if api_key.strip():
        try:
            from google import genai
            client = genai.Client(api_key=api_key.strip())
            prompt = f\"\"\"Actua como Showrunner y Director de Cine. Crea una produccion audiovisual completa en JSON puro (sin markdown):
Titulo: {title}
Formato: {format_type}
Estilo Visual: {visual_style}
Premisa: {premise}
Capitulos: {chapters}, Tomas por capitulo: {shots_per_chap}

Devuelve exactamente este esquema JSON:
{{
  \"synopsis\": \"sinopsis comercial\",
  \"characters\": [
    {{\"name\": \"Nombre\", \"role\": \"Protagonista/Antagonista\", \"appearance\": \"rasgos fisicos detallados\", \"wardrobe\": \"vestuario fijo\", \"voice_profile\": \"tipo de voz\"}}
  ],
  \"scenes\": [
    {{\"chapter_num\": 1, \"shot_order\": 1, \"title\": \"Titulo toma\", \"location\": \"Locacion\", \"camera_lens\": \"35mm Anamorfico\", \"camera_move\": \"Drone Ascendente\", \"lighting\": \"Hora Dorada\", \"dialogue\": \"Dialogo emotivo\", \"visual_prompt\": \"Descripcion visual detallada en ingles/espanol para render 8K\", \"music_mood\": \"Orquesta Epica\", \"duration_sec\": 4.0}}
  ]
}}\"\"\"
            resp = client.models.generate_content(model=\"gemini-2.5-flash\", contents=prompt)
            raw = resp.text.strip()
            if raw.startswith(\"```\"):
                raw = raw.split(\"\\n\", 1)[1].rsplit(\"```\", 1)[0]
            return json.loads(raw), \"Gemini 2.5 Flash (Nube)\"
        except Exception as e:
            st.warning(f\"Aviso API Gemini ({e}). Usando Motor Director Local integrado.\")

    # Motor Director Local Deterministico (funciona 100% sin internet ni claves)
    lenses = [\"24mm Gran Angular IMAX\", \"35mm Anamorfico\", \"50mm Cine Prime\", \"85mm Retrato Bokeh\"]
    moves = [\"Travelling Frontal\", \"Paneo Cinematico\", \"Drone Aereo 360\", \"Steadicam Seguimiento\"]
    lights = [\"Hora Dorada Volumetrica\", \"Neon Cyberpunk Nocturno\", \"Luz Natural Estudio\", \"Claroscuro Dramatico\"]
    moods = [\"Orquesta Sinfonica Epica\", \"Tension Dramatica Cuerdas\", \"Aventura Animada Alegre\", \"Bolero / Piano Emotivo\"]

    chars = [
        {\"name\": \"Alex Rivera\", \"role\": \"Protagonista\", \"appearance\": \"Joven expresivo, mirada determinada, rasgos definidos\", \"wardrobe\": \"Chaqueta oscura estilizada y emblema dorado\", \"voice_profile\": \"Voz Principal Juvenil\"},
        {\"name\": \"Valeria Solis\", \"role\": \"Co-Protagonista\", \"appearance\": \"Carismatica, cabello oscuro ondulado, postura elegante\", \"wardrobe\": \"Atuendo moderno tonos cian y plata\", \"voice_profile\": \"Voz Femenina Expresiva\"},
        {\"name\": \"Dr. Magnus\", \"role\": \"Antagonista\", \"appearance\": \"Imponente, mirada calculadora, cicatriz sutil\", \"wardrobe\": \"Abrigo largo negro de gala\", \"voice_profile\": \"Baritono Grave\"}
    ]
    scenes = []
    for ch in range(1, chapters + 1):
        for sh in range(1, shots_per_chap + 1):
