@echo off
title BASA HOLLYWOOD ULTRA 8K STUDIO - INSTALADOR Y ARRANQUE AUTOMATICO
color 0B
echo ============================================================================
echo   BASA HOLLYWOOD ULTRA 8K STUDIO - CINE, SERIES, TELENOVELAS Y MUNEQUITOS IA
echo   Arquitectura No Destructiva · SQLite + JSON + NumPy + FFmpeg 8K Lanczos
echo ============================================================================
echo.
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python 3.10+ no detectado en el PATH. Instala Python primero.
    pause
    exit /b 1
)
if not exist "venv" (
    echo [1/3] Creando entorno virtual aislado en studio_ultra_8k\venv ...
    python -m venv venv
)
call venv\Scripts\activate.bat
echo [2/3] Instalando dependencias requeridas (streamlit, sqlalchemy, numpy, scipy, pillow)...
pip install --quiet --upgrade pip
pip install --quiet streamlit sqlalchemy numpy scipy pillow google-genai
echo.
echo [3/3] Arrancando BASA HOLLYWOOD ULTRA 8K STUDIO en http://localhost:8501 ...
streamlit run studio_ui.py --server.port 8501
pause
