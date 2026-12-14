import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Wand2,
  Crop,
  RotateCw,
  RotateCcw,
  FlipHorizontal,
  Eraser,
  Sparkles,
  Download,
  Save,
  Layers,
  Upload,
  Link2,
  Film,
  Undo2,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  KeyRound,
  Check,
  Sliders,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';
import { SavedMediaProject } from '../../types';
import {
  generateFreeAiText,
  getCanvasSafeImageUrl,
  getOptionalGeminiKey,
  getPollinationsImageUrl,
  setOptionalGeminiKey,
} from '../../utils/freeAi';
import { saveProject, downloadProjectAsset } from '../../utils/projectDb';

interface ImageStudioModuleProps {
  initialSubTab?: 'editor' | 'composer';
  editingProject?: SavedMediaProject | null;
  onClearEditingProject?: () => void;
  onSendToVideo?: (imageDataUrl: string, title?: string) => void;
  onProjectSaved?: (project: SavedMediaProject) => void;
}

type FilterPreset = 'original' | 'dorado' | 'noir' | 'vintage' | 'frio' | 'vibrante';
type ArtTemplate = 'cine_dramatico' | 'autobiografico' | 'videoclip' | 'hollywood';

interface BrushStroke {
  points: { x: number; y: number }[];
  size: number;
  mode: 'heal' | 'erase_dark';
}

interface CompositeLayer {
  id: string;
  label: string;
  src: string;
  x: number; // 0..100 % center X
  y: number; // 0..100 % center Y
  scale: number; // 0.2 .. 2.2
  rotation: number; // deg
  opacity: number; // 0.1 .. 1
  blendMode: GlobalCompositeOperation;
  softPortraitMask: boolean;
  isBackground?: boolean;
}

const BASA_ASSET_PRESETS = [
  { label: 'Lic. Pedro Baldera (Actor Principal)', url: '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg' },
  { label: 'Masú (2do Personaje · Madre)', url: '/assets/aistudio/Masu_y_Jhonelfri_33f19ff8.jpg' },
  { label: 'Pedro · Retrato Mayor (Cap. 1)', url: '/assets/aistudio/4-MAYOR_226dbb65.jpg' },
  { label: '12 Años Cargando Ladrillos', url: '/assets/aistudio/1-_12_A_OS_CARGANDO_LADRILLOS_f0e3ea17.jpg' },
  { label: 'Consejo de Madre Masú', url: '/assets/aistudio/2-CONSEJO_MADRE_6abd3218.jpg' },
  { label: 'En la Noche el Lápiz', url: '/assets/aistudio/3-EN_LA_NOCHE_EL_LAPIZ_3d9294d8.jpg' },
  { label: '¿Tú Qué Decides? (Lápiz Iluminado)', url: '/assets/aistudio/y_tu_que_decides__2__2e5cf85b.jpeg' },
  { label: 'Estudio Consola BASA', url: '/src/assets/images/basa_studio_console_1794460217001.jpg' },
];

const ART_TEMPLATES: Record<
  ArtTemplate,
  { name: string; desc: string; promptTag: string; bars: boolean; tint: string }
> = {
  cine_dramatico: {
    name: 'Cine Dramático',
    desc: 'Viñeta profunda, contraste cálido y encuadre 16:9 de sala de cine.',
    promptTag: 'dramatic cinema lighting, deep shadows, warm rim light, 35mm film grain, masterpiece 8k',
    bars: true,
    tint: 'rgba(18, 12, 4, 0.14)',
  },
  autobiografico: {
    name: 'Autobiográfico',
    desc: 'Tonos dorados nostálgicos ideales para memorias y documentales reales.',
    promptTag: 'biographical documentary photography, golden nostalgic glow, authentic emotional portrait, 8k',
    bars: false,
    tint: 'rgba(255, 200, 90, 0.10)',
  },
  videoclip: {
    name: 'Videoclip Musical',
    desc: 'Colores vibrantes, saturación urbana y brillo dorado estilo estreno RD.',
    promptTag: 'urban music video still, vibrant golden and amber lighting, luxury studio energy, 8k',
    bars: false,
    tint: 'rgba(255, 215, 0, 0.08)',
  },
  hollywood: {
    name: 'Estilo Hollywood',
    desc: 'Contraste anamórfico azul-ámbar con franjas cinemascope de estreno.',
    promptTag: 'Hollywood blockbuster anamorphic lens, teal and gold color grading, epic cinema frame, 8k',
    bars: true,
    tint: 'rgba(12, 32, 48, 0.16)',
  },
};

function applySharpenConvolution(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
  if (strength <= 0) return;
  const amount = Math.min(1.5, (strength / 100) * 1.35);
  const srcData = ctx.getImageData(0, 0, w, h);
  const dstData = ctx.createImageData(w, h);
  const s = srcData.data;
  const d = dstData.data;
  const center = 1 + 4 * amount;
  const side = -amount;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        d[idx] = s[idx];
        d[idx + 1] = s[idx + 1];
        d[idx + 2] = s[idx + 2];
        d[idx + 3] = s[idx + 3];
        continue;
      }
      const up = ((y - 1) * w + x) * 4;
      const down = ((y + 1) * w + x) * 4;
      const left = (y * w + (x - 1)) * 4;
      const right = (y * w + (x + 1)) * 4;

      for (let c = 0; c < 3; c++) {
        const val =
          s[idx + c] * center +
          (s[up + c] + s[down + c] + s[left + c] + s[right + c]) * side;
        d[idx + c] = Math.max(0, Math.min(255, val));
      }
      d[idx + 3] = s[idx + 3];
    }
  }
  ctx.putImageData(dstData, 0, 0);
}

export const ImageStudioModule: React.FC<ImageStudioModuleProps> = ({
  initialSubTab = 'editor',
  editingProject,
  onClearEditingProject,
  onSendToVideo,
  onProjectSaved,
}) => {
  const [subTab, setSubTab] = useState<'editor' | 'composer'>(initialSubTab);

  // Free Mode + Optional Gemini Key UI
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState(getOptionalGeminiKey());
  const [keySavedToast, setKeySavedToast] = useState(false);

  // ============================================
  // MODULE 1: HD IMAGE EDITOR STATE
  // ============================================
  const [projectTitle, setProjectTitle] = useState('Retrato HD Lic. Pedro Baldera');
  const [sourceUrl, setSourceUrl] = useState('/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg');
  const [urlInput, setUrlInput] = useState('');
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [isLoadingImg, setIsLoadingImg] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);

  // Adjustments
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(105);
  const [saturation, setSaturation] = useState(104);
  const [sharpness, setSharpness] = useState(25);
  const [filterPreset, setFilterPreset] = useState<FilterPreset>('original');
  const [rotation90, setRotation90] = useState(0); // 0, 90, 180, 270
  const [fineAngle, setFineAngle] = useState(0); // -45 .. 45
  const [flipH, setFlipH] = useState(false);

  // Crop (%)
  const [cropMode, setCropMode] = useState(false);
  const [cropRect, setCropRect] = useState({ x: 5, y: 5, w: 90, h: 90 });
  const [appliedCrop, setAppliedCrop] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  // Eraser / Cleanup brush
  const [eraserActive, setEraserActive] = useState(false);
  const [eraserSize, setEraserSize] = useState(24);
  const [eraserMode, setEraserMode] = useState<'heal' | 'erase_dark'>('heal');
  const [strokes, setStrokes] = useState<BrushStroke[]>([]);
  const isDrawingRef = useRef(false);
  const currentStrokeRef = useRef<BrushStroke | null>(null);

  // Free AI Image Gen & AI Upscale Prompt
  const [aiImagePrompt, setAiImagePrompt] = useState(
    'Retrato cinematográfico 8K de Lic. Pedro Baldera en oficina elegante con libros y luz dorada'
  );
  const [aiEnhancedUrl, setAiEnhancedUrl] = useState<string | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [optimizedPromptNote, setOptimizedPromptNote] = useState('');

  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const editorCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // ============================================
  // MODULE 2: SCENE & CHARACTER COMPOSER STATE
  // ============================================
  const [compTitle, setCompTitle] = useState('Escena Pedro y Masú · Legado del Lápiz');
  const [compAspect, setCompAspect] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [artTemplate, setArtTemplate] = useState<ArtTemplate>('cine_dramatico');
  const [sceneOverlayText, setSceneOverlayText] = useState('EL LÁPIZ PESA MÁS QUE EL PICO');
  const [sceneAiPrompt, setSceneAiPrompt] = useState(
    'Estudio de contabilidad cálido con escritorio de madera, libros y luz dorada cinematográfica en República Dominicana'
  );
  const [layers, setLayers] = useState<CompositeLayer[]>([
    {
      id: 'layer-bg',
      label: 'Fondo Escena: En la Noche el Lápiz',
      src: '/assets/aistudio/3-EN_LA_NOCHE_EL_LAPIZ_3d9294d8.jpg',
      x: 50,
      y: 50,
      scale: 1.25,
      rotation: 0,
      opacity: 0.9,
      blendMode: 'source-over',
      softPortraitMask: false,
      isBackground: true,
    },
    {
      id: 'layer-pedro',
      label: 'Actor Principal: Lic. Pedro Baldera',
      src: '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
      x: 28,
      y: 52,
      scale: 0.72,
      rotation: 0,
      opacity: 1,
      blendMode: 'source-over',
      softPortraitMask: true,
    },
    {
      id: 'layer-masu',
      label: '2do Personaje: Masú (Madre)',
      src: '/assets/aistudio/Masu_y_Jhonelfri_33f19ff8.jpg',
      x: 72,
      y: 52,
      scale: 0.68,
      rotation: 0,
      opacity: 1,
      blendMode: 'source-over',
      softPortraitMask: true,
    },
  ]);
  const [selectedLayerId, setSelectedLayerId] = useState<string>('layer-pedro');
  const [isGeneratingSceneAi, setIsGeneratingSceneAi] = useState(false);
  const composerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const layerImageCacheRef = useRef<Record<string, HTMLImageElement>>({});
  const draggingLayerRef = useRef(false);

  // Sync subTab prop or editing project
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (!editingProject) return;
    if (editingProject.type === 'image') {
      setSubTab('editor');
      setProjectTitle(editingProject.title);
      const p = editingProject.payload || {};
      if (p.sourceUrl) setSourceUrl(p.sourceUrl);
      else if (editingProject.mediaDataUrl) setSourceUrl(editingProject.mediaDataUrl);
      if (typeof p.brightness === 'number') setBrightness(p.brightness);
      if (typeof p.contrast === 'number') setContrast(p.contrast);
      if (typeof p.saturation === 'number') setSaturation(p.saturation);
      if (typeof p.sharpness === 'number') setSharpness(p.sharpness);
      if (p.filterPreset) setFilterPreset(p.filterPreset);
      if (typeof p.rotation90 === 'number') setRotation90(p.rotation90);
      if (typeof p.fineAngle === 'number') setFineAngle(p.fineAngle);
      if (typeof p.flipH === 'boolean') setFlipH(p.flipH);
      setAppliedCrop(p.appliedCrop || null);
      setStrokes(Array.isArray(p.strokes) ? p.strokes : []);
    } else if (editingProject.type === 'composition') {
      setSubTab('composer');
      setCompTitle(editingProject.title);
      const p = editingProject.payload || {};
      if (p.compAspect) setCompAspect(p.compAspect);
      if (p.artTemplate) setArtTemplate(p.artTemplate);
      if (typeof p.sceneOverlayText === 'string') setSceneOverlayText(p.sceneOverlayText);
      if (Array.isArray(p.layers) && p.layers.length > 0) {
        setLayers(p.layers);
        setSelectedLayerId(p.layers[0].id);
      }
    }
    if (onClearEditingProject) onClearEditingProject();
  }, [editingProject, onClearEditingProject]);

  // Load Image into HTMLImageElement safely via proxy for external URLs
  useEffect(() => {
    if (!sourceUrl) return;
    let active = true;
    setIsLoadingImg(true);
    setImgError(null);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active) return;
      setLoadedImg(img);
      setIsLoadingImg(false);
    };
    img.onerror = () => {
      if (!active) return;
      setImgError('No se pudo cargar esa imagen. Verifica el enlace o sube otro archivo.');
      setIsLoadingImg(false);
    };
    img.src = getCanvasSafeImageUrl(sourceUrl);
    return () => {
      active = false;
    };
  }, [sourceUrl]);

  // Render HD Editor Canvas whenever parameters or image change
  const renderEditorCanvas = useCallback(() => {
    const canvas = editorCanvasRef.current;
    if (!canvas || !loadedImg) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cRect = appliedCrop || { x: 0, y: 0, w: 100, h: 100 };
    const sx = (cRect.x / 100) * loadedImg.naturalWidth;
    const sy = (cRect.y / 100) * loadedImg.naturalHeight;
    const sw = Math.max(20, (cRect.w / 100) * loadedImg.naturalWidth);
    const sh = Math.max(20, (cRect.h / 100) * loadedImg.naturalHeight);

    const totalRotDeg = (rotation90 + fineAngle) % 360;
    const isSwapped = rotation90 % 180 !== 0;
    const maxDim = 960;
    const baseW = isSwapped ? sh : sw;
    const baseH = isSwapped ? sw : sh;
    const ratio = Math.min(1, maxDim / Math.max(baseW, baseH));
    const cw = Math.max(240, Math.round(baseW * ratio));
    const ch = Math.max(240, Math.round(baseH * ratio));

    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#0A0A0A';
    ctx.fillRect(0, 0, cw, ch);

    // Filter string
    let presetFilter = '';
    if (filterPreset === 'dorado') presetFilter = 'sepia(22%) contrast(112%) saturate(118%)';
    else if (filterPreset === 'noir') presetFilter = 'grayscale(100%) contrast(132%)';
    else if (filterPreset === 'vintage') presetFilter = 'sepia(42%) brightness(96%) contrast(104%)';
    else if (filterPreset === 'frio') presetFilter = 'hue-rotate(190deg) saturate(85%) contrast(110%)';
    else if (filterPreset === 'vibrante') presetFilter = 'saturate(142%) contrast(110%)';

    ctx.save();
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) ${presetFilter}`.trim();
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((totalRotDeg * Math.PI) / 180);
    if (flipH) ctx.scale(-1, 1);

    const drawW = isSwapped ? ch : cw;
    const drawH = isSwapped ? cw : ch;
    ctx.drawImage(loadedImg, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Apply HD sharpness convolution
    if (sharpness > 0) {
      applySharpenConvolution(ctx, cw, ch, sharpness);
    }

    // Apply Eraser / Cleanup strokes
    const allStrokes = currentStrokeRef.current ? [...strokes, currentStrokeRef.current] : strokes;
    for (const st of allStrokes) {
      if (st.points.length === 0) continue;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = st.size;
      if (st.mode === 'heal') {
        // Soft cleanup blend using sampled warm backdrop tone + gentle translucent cover
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(20, 20, 22, 0.52)';
        ctx.shadowColor = 'rgba(18, 18, 20, 0.65)';
        ctx.shadowBlur = Math.max(6, st.size * 0.55);
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = '#0A0A0A';
      }
      ctx.beginPath();
      st.points.forEach((pt, idx) => {
        const px = (pt.x / 100) * cw;
        const py = (pt.y / 100) * ch;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Draw Crop selection overlay preview if cropMode active
    if (cropMode) {
      const rx = (cropRect.x / 100) * cw;
      const ry = (cropRect.y / 100) * ch;
      const rw = (cropRect.w / 100) * cw;
      const rh = (cropRect.h / 100) * ch;

      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, cw, ry);
      ctx.fillRect(0, ry + rh, cw, ch - (ry + rh));
      ctx.fillRect(0, ry, rx, rh);
      ctx.fillRect(rx + rw, ry, cw - (rx + rw), rh);
      ctx.strokeStyle = '#FFD700';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }
  }, [
    loadedImg,
    appliedCrop,
    rotation90,
    fineAngle,
    flipH,
    brightness,
    contrast,
    saturation,
    sharpness,
    filterPreset,
    strokes,
    cropMode,
    cropRect,
  ]);

  useEffect(() => {
    renderEditorCanvas();
  }, [renderEditorCanvas]);

  const getPointerPct = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
      x: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
    };
  };

  const handleEditorPointerDown = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!eraserActive || !editorCanvasRef.current) return;
    isDrawingRef.current = true;
    const pt = getPointerPct(e, editorCanvasRef.current);
    currentStrokeRef.current = { points: [pt], size: eraserSize, mode: eraserMode };
    renderEditorCanvas();
  };

  const handleEditorPointerMove = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!eraserActive || !isDrawingRef.current || !currentStrokeRef.current || !editorCanvasRef.current)
      return;
    const pt = getPointerPct(e, editorCanvasRef.current);
    currentStrokeRef.current.points.push(pt);
    renderEditorCanvas();
  };

  const handleEditorPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (currentStrokeRef.current) {
      const done = currentStrokeRef.current;
      currentStrokeRef.current = null;
      setStrokes((prev) => [...prev, done]);
    }
  };

  const handleUploadEditorFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProjectTitle(file.name.replace(/\.[^.]+$/, ''));
        setSourceUrl(reader.result);
        setAppliedCrop(null);
        setStrokes([]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLoadExternalUrl = () => {
    if (!urlInput.trim()) return;
    setSourceUrl(urlInput.trim());
    setAppliedCrop(null);
    setStrokes([]);
  };

  const handleAiEnhanceOrGenerate = async () => {
    setIsGeneratingAi(true);
    setOptimizedPromptNote('');
    try {
      const { text, engine } = await generateFreeAiText(
        `Convierte esta idea visual en un prompt fotográfico en inglés de máximo 28 palabras para generar una imagen 8K cinematográfica realista (sin texto ni marcas de agua): "${aiImagePrompt}". Devuelve SOLO el prompt en inglés.`,
        `${aiImagePrompt}, cinematic 8k ultra hd photography, studio golden rim light, sharp focus`
      );
      const cleanPrompt = text.replace(/^"|"$/g, '').slice(0, 220);
      setOptimizedPromptNote(`Prompt optimizado (${engine}): ${cleanPrompt}`);
      const generatedUrl = getPollinationsImageUrl(cleanPrompt, 1280, 720);
      setAiEnhancedUrl(generatedUrl);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleApplyAspectCrop = (aspect: 'free' | '16:9' | '9:16' | '1:1' | '3:4') => {
    setCropMode(true);
    if (aspect === 'free') setCropRect({ x: 8, y: 8, w: 84, h: 84 });
    else if (aspect === '16:9') setCropRect({ x: 5, y: 18, w: 90, h: 64 });
    else if (aspect === '9:16') setCropRect({ x: 25, y: 5, w: 50, h: 90 });
    else if (aspect === '1:1') setCropRect({ x: 15, y: 10, w: 70, h: 80 });
    else if (aspect === '3:4') setCropRect({ x: 20, y: 5, w: 60, h: 90 });
  };

  const exportEditorDataUrl = (mime: 'image/png' | 'image/jpeg' = 'image/png'): string | null => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return null;
    const prevCropMode = cropMode;
    if (prevCropMode) setCropMode(false);
    return canvas.toDataURL(mime, 0.94);
  };

  const handleSaveEditorProject = async () => {
    const dataUrl = exportEditorDataUrl('image/png');
    if (!dataUrl) return;
    const saved = await saveProject({
      id: editingProject?.type === 'image' ? editingProject.id : `img-${Date.now()}`,
      type: 'image',
      title: projectTitle || 'Imagen Editada BASA HD',
      subtitle: `Filtro: ${filterPreset} · Nitidez: ${sharpness}%`,
      previewUrl: dataUrl,
      mediaDataUrl: dataUrl,
      payload: {
        sourceUrl,
        brightness,
        contrast,
        saturation,
        sharpness,
        filterPreset,
        rotation90,
        fineAngle,
        flipH,
        appliedCrop,
        strokes,
      },
    });
    if (onProjectSaved) onProjectSaved(saved);
    setSavedFeedback('✓ Imagen HD guardada en Mis Proyectos');
    setTimeout(() => setSavedFeedback(null), 3000);
  };

  const handleDownloadEditor = (ext: 'png' | 'jpg') => {
    const mime = ext === 'jpg' ? 'image/jpeg' : 'image/png';
    const dataUrl = exportEditorDataUrl(mime);
    if (!dataUrl) return;
    downloadProjectAsset(
      {
        id: 'dl',
        type: 'image',
        title: projectTitle || 'basa_imagen_hd',
        mediaDataUrl: dataUrl,
        createdAt: '',
        updatedAt: '',
      },
      ext
    );
  };

  // ============================================
  // COMPOSER RENDERING & HANDLERS (MODULE 2)
  // ============================================
  const renderComposerCanvas = useCallback(async () => {
    const canvas = composerCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = compAspect === '9:16' ? 720 : compAspect === '1:1' ? 960 : 1280;
    const H = compAspect === '9:16' ? 1280 : compAspect === '1:1' ? 960 : 720;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }

    ctx.fillStyle = '#08080A';
    ctx.fillRect(0, 0, W, H);

    // Load all missing images first
    await Promise.all(
      layers.map(
        (layer) =>
          new Promise<void>((resolve) => {
            const safeSrc = getCanvasSafeImageUrl(layer.src);
            if (layerImageCacheRef.current[safeSrc]) {
              resolve();
              return;
            }
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              layerImageCacheRef.current[safeSrc] = img;
              resolve();
            };
            img.onerror = () => resolve();
            img.src = safeSrc;
          })
      )
    );

    // Draw layers in order
    for (const layer of layers) {
      const safeSrc = getCanvasSafeImageUrl(layer.src);
      const img = layerImageCacheRef.current[safeSrc];
      if (!img) continue;

      const baseTarget = layer.isBackground ? Math.max(W, H) : Math.min(W, H) * 0.56;
      const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
      let dw = baseTarget * layer.scale;
      let dh = dw / ratio;
      if (layer.isBackground && dh < H * layer.scale) {
        dh = H * layer.scale;
        dw = dh * ratio;
      }

      const cx = (layer.x / 100) * W;
      const cy = (layer.y / 100) * H;

      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blendMode;
      ctx.translate(cx, cy);
      ctx.rotate((layer.rotation * Math.PI) / 180);

      if (layer.softPortraitMask) {
        const radius = Math.min(dw, dh) * 0.46;
        ctx.beginPath();
        ctx.ellipse(0, 0, radius, Math.min(dw, dh) * 0.48, 0, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
      }

      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();

      // Subtle golden rim around portrait layers
      if (layer.softPortraitMask && !layer.isBackground) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((layer.rotation * Math.PI) / 180);
        ctx.strokeStyle = 'rgba(255, 215, 0, 0.72)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        const radius = Math.min(dw, dh) * 0.46;
        ctx.ellipse(0, 0, radius, Math.min(dw, dh) * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Art Direction Template Finishing
    const tpl = ART_TEMPLATES[artTemplate];
    ctx.save();
    ctx.fillStyle = tpl.tint;
    ctx.fillRect(0, 0, W, H);

    // Cinematic Vignette
    const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    if (tpl.bars) {
      const barH = Math.round(H * 0.085);
      ctx.fillStyle = '#050507';
      ctx.fillRect(0, 0, W, barH);
      ctx.fillRect(0, H - barH, W, barH);
      ctx.fillStyle = 'rgba(255, 215, 0, 0.55)';
      ctx.fillRect(0, barH, W, 2);
      ctx.fillRect(0, H - barH - 2, W, 2);
    }

    if (sceneOverlayText.trim()) {
      ctx.fillStyle = '#FFD700';
      ctx.font = `900 ${compAspect === '9:16' ? 30 : 34}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = 14;
      ctx.fillText(sceneOverlayText.trim().slice(0, 48), W / 2, H - (tpl.bars ? Math.round(H * 0.115) : 44));
    }
    ctx.restore();
  }, [layers, compAspect, artTemplate, sceneOverlayText]);

  useEffect(() => {
    if (subTab === 'composer') {
      renderComposerCanvas();
    }
  }, [subTab, renderComposerCanvas]);

  const selectedLayer = layers.find((l) => l.id === selectedLayerId) || layers[0];

  const handleComposerPointerDown = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!composerCanvasRef.current || !selectedLayer) return;
    draggingLayerRef.current = true;
    const pt = getPointerPct(e, composerCanvasRef.current);
    setLayers((prev) =>
      prev.map((l) => (l.id === selectedLayer.id ? { ...l, x: pt.x, y: pt.y } : l))
    );
  };

  const handleComposerPointerMove = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!draggingLayerRef.current || !composerCanvasRef.current || !selectedLayer) return;
    const pt = getPointerPct(e, composerCanvasRef.current);
    setLayers((prev) =>
      prev.map((l) => (l.id === selectedLayer.id ? { ...l, x: pt.x, y: pt.y } : l))
    );
  };

  const handleComposerPointerUp = () => {
    draggingLayerRef.current = false;
  };

  const handleAddLayerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const id = `layer-${Date.now()}`;
        setLayers((prev) => [
          ...prev,
          {
            id,
            label: file.name.replace(/\.[^.]+$/, ''),
            src: reader.result as string,
            x: 50,
            y: 50,
            scale: 0.65,
            rotation: 0,
            opacity: 1,
            blendMode: 'source-over',
            softPortraitMask: true,
          },
        ]);
        setSelectedLayerId(id);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRecreateSceneWithAi = async () => {
    setIsGeneratingSceneAi(true);
    try {
      const tpl = ART_TEMPLATES[artTemplate];
      const charsDesc = layers
        .filter((l) => !l.isBackground)
        .map((l) => l.label)
        .join(', ');
      const { text } = await generateFreeAiText(
        `Describe en inglés en máximo 30 palabras una escena de cine realista sin texto para fondo/escenario combinando "${sceneAiPrompt}" con estilo "${tpl.promptTag}" para los personajes: ${charsDesc || 'protagonistas dominicanos'}. Solo devuelve el prompt.`,
        `${sceneAiPrompt}, ${tpl.promptTag}`
      );
      const W = compAspect === '9:16' ? 720 : 1280;
      const H = compAspect === '9:16' ? 1280 : 720;
      const bgUrl = getPollinationsImageUrl(text.replace(/^"|"$/g, ''), W, H);
      setLayers((prev) => {
        const bgIdx = prev.findIndex((l) => l.isBackground);
        if (bgIdx >= 0) {
          return prev.map((l, idx) =>
            idx === bgIdx ? { ...l, src: bgUrl, label: `Escena IA (${tpl.name})` } : l
          );
        }
        return [
          {
            id: `layer-ai-bg-${Date.now()}`,
            label: `Escena IA (${tpl.name})`,
            src: bgUrl,
            x: 50,
            y: 50,
            scale: 1.05,
            rotation: 0,
            opacity: 1,
            blendMode: 'source-over',
            softPortraitMask: false,
            isBackground: true,
          },
          ...prev,
        ];
      });
    } finally {
      setIsGeneratingSceneAi(false);
    }
  };

  const handleSaveComposerProject = async () => {
    const canvas = composerCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png', 0.94);
    const saved = await saveProject({
      id: editingProject?.type === 'composition' ? editingProject.id : `comp-${Date.now()}`,
      type: 'composition',
      title: compTitle || 'Composición Escena BASA',
      subtitle: `${ART_TEMPLATES[artTemplate].name} · ${layers.length} capas`,
      previewUrl: dataUrl,
      mediaDataUrl: dataUrl,
      payload: {
        compAspect,
        artTemplate,
        sceneOverlayText,
        layers,
      },
    });
    if (onProjectSaved) onProjectSaved(saved);
    setSavedFeedback('✓ Composición guardada en Mis Proyectos');
    setTimeout(() => setSavedFeedback(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner + Free AI Mode Indicator */}
      <div className="bg-[#121212] border border-[#FFD700]/30 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="text-[#FFD700] font-bold">ESTUDIO DE IMAGEN HD &amp; COMPOSICIÓN DE ESCENAS</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-400 font-bold">Modo Libre Gratuito Activo (Sin Clave API)</span>
          </div>
          <h2 className="text-2xl font-black text-white font-display">
            Edición Profesional 100/100 HD &amp; Mezcla de Personajes
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-xl">
            <button
              onClick={() => setSubTab('editor')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                subTab === 'editor' ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Wand2 className="w-4 h-4" />
              <span>Editor Imagen HD</span>
            </button>
            <button
              onClick={() => setSubTab('composer')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                subTab === 'composer' ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Compositor Personajes</span>
            </button>
          </div>

          <button
            onClick={() => setShowKeyBox(!showKeyBox)}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#FFD700]" />
            <span>{geminiKeyInput ? 'Gemini Key Activa' : 'Clave Gemini (Opcional)'}</span>
          </button>
        </div>
      </div>

      {showKeyBox && (
        <div className="bg-[#121212] border border-zinc-800 rounded-xl p-4 flex flex-wrap items-center gap-3">
          <div className="text-xs text-zinc-300 flex-1 min-w-[240px]">
            <strong className="text-[#FFD700]">Modo Libre por defecto:</strong> Imágenes (Pollinations.ai), guiones y voces funcionan 100% gratis sin clave. Si deseas usar tu propia clave de Gemini AI como motor adicional, pégala aquí (se guarda solo en tu navegador):
          </div>
          <input
            type="password"
            value={geminiKeyInput}
            onChange={(e) => setGeminiKeyInput(e.target.value)}
            placeholder="AIza... (opcional)"
            className="bg-[#181818] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white w-64 focus:outline-none focus:border-[#FFD700]"
          />
          <button
            onClick={() => {
              setOptionalGeminiKey(geminiKeyInput);
              setKeySavedToast(true);
              setTimeout(() => setKeySavedToast(false), 2000);
            }}
            className="min-h-[38px] px-4 py-2 rounded-lg bg-[#FFD700] text-black text-xs font-bold flex items-center gap-1.5"
          >
            {keySavedToast ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            <span>{keySavedToast ? 'Guardada' : 'Guardar Clave'}</span>
          </button>
        </div>
      )}

      {savedFeedback && (
        <div className="bg-emerald-950/70 border border-emerald-600/60 text-emerald-300 text-xs font-bold px-4 py-2.5 rounded-xl flex items-center justify-between">
          <span>{savedFeedback}</span>
        </div>
      )}

      {/* ================================================= */}
      {/* SUBTAB 1: HD IMAGE EDITOR & AI UPSCALER           */}
      {/* ================================================= */}
      {subTab === 'editor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Controls */}
          <div className="lg:col-span-5 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-5">
            <div className="space-y-2">
              <label className="block text-xs font-mono text-zinc-400">Nombre del Proyecto / Foto:</label>
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
              />
            </div>

            {/* Source Loader */}
            <div className="space-y-2.5 pt-2 border-t border-zinc-800">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-[#FFD700]" />
                <span>Cargar Foto de Personaje o Escena</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <label className="min-h-[40px] cursor-pointer px-3 py-2 rounded-lg bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-bold flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Subir Foto Propia</span>
                  <input type="file" accept="image/*" onChange={handleUploadEditorFile} className="hidden" />
                </label>

                <select
                  value={BASA_ASSET_PRESETS.some((p) => p.url === sourceUrl) ? sourceUrl : ''}
                  onChange={(e) => {
                    const hit = BASA_ASSET_PRESETS.find((p) => p.url === e.target.value);
                    if (hit) {
                      setProjectTitle(hit.label);
                      setSourceUrl(hit.url);
                      setAppliedCrop(null);
                      setStrokes([]);
                    }
                  }}
                  className="min-h-[40px] flex-1 bg-[#181818] border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-[#FFD700]"
                >
                  <option value="">Elegir de Galería BASA (Pedro / Masú...)</option>
                  {BASA_ASSET_PRESETS.map((p) => (
                    <option key={p.url} value={p.url}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Pegar enlace (URL) de imagen pública/libre..."
                  className="flex-1 bg-[#181818] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                />
                <button
                  onClick={handleLoadExternalUrl}
                  className="min-h-[38px] px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white flex items-center gap-1"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#FFD700]" />
                  <span>Cargar</span>
                </button>
              </div>
            </div>

            {/* Crop & Rotate Tools */}
            <div className="space-y-3 pt-2 border-t border-zinc-800">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span className="flex items-center gap-1.5">
                  <Crop className="w-3.5 h-3.5 text-[#FFD700]" />
                  <span>Recortar &amp; Rotar</span>
                </span>
                <button
                  onClick={() => {
                    setBrightness(100);
                    setContrast(105);
                    setSaturation(104);
                    setSharpness(25);
                    setFilterPreset('original');
                    setRotation90(0);
                    setFineAngle(0);
                    setFlipH(false);
                    setAppliedCrop(null);
                    setCropMode(false);
                    setStrokes([]);
                  }}
                  className="text-[11px] font-mono text-zinc-400 hover:text-[#FFD700]"
                >
                  Restaurar Todo
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setRotation90((r) => (r + 270) % 360)}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs text-white flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>-90°</span>
                </button>
                <button
                  onClick={() => setRotation90((r) => (r + 90) % 360)}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs text-white flex items-center gap-1"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>+90°</span>
                </button>
                <button
                  onClick={() => setFlipH(!flipH)}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1 ${
                    flipH ? 'bg-[#FFD700] text-black border-[#FFD700] font-bold' : 'bg-zinc-900 border-zinc-700 text-white'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  <span>Voltear</span>
                </button>
                <button
                  onClick={() => (cropMode ? setCropMode(false) : handleApplyAspectCrop('free'))}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1 ${
                    cropMode ? 'bg-[#FFD700] text-black border-[#FFD700] font-bold' : 'bg-zinc-900 border-zinc-700 text-white'
                  }`}
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>{cropMode ? 'Cerrar Recorte' : 'Recortar'}</span>
                </button>
              </div>

              {cropMode && (
                <div className="p-3 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-2.5 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    {(['free', '16:9', '9:16', '1:1', '3:4'] as const).map((asp) => (
                      <button
                        key={asp}
                        onClick={() => handleApplyAspectCrop(asp)}
                        className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] font-mono text-[#FFD700]"
                      >
                        {asp === 'free' ? 'Libre' : asp}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-zinc-400">
                      Inicio X ({cropRect.x}%)
                      <input
                        type="range"
                        min="0"
                        max="60"
                        value={cropRect.x}
                        onChange={(e) => setCropRect((r) => ({ ...r, x: Number(e.target.value) }))}
                        className="w-full accent-[#FFD700]"
                      />
                    </label>
                    <label className="text-[11px] text-zinc-400">
                      Inicio Y ({cropRect.y}%)
                      <input
                        type="range"
                        min="0"
                        max="60"
                        value={cropRect.y}
                        onChange={(e) => setCropRect((r) => ({ ...r, y: Number(e.target.value) }))}
                        className="w-full accent-[#FFD700]"
                      />
                    </label>
                    <label className="text-[11px] text-zinc-400">
                      Ancho ({cropRect.w}%)
                      <input
                        type="range"
                        min="20"
                        max={100 - cropRect.x}
                        value={cropRect.w}
                        onChange={(e) => setCropRect((r) => ({ ...r, w: Number(e.target.value) }))}
                        className="w-full accent-[#FFD700]"
                      />
                    </label>
                    <label className="text-[11px] text-zinc-400">
                      Alto ({cropRect.h}%)
                      <input
                        type="range"
                        min="20"
                        max={100 - cropRect.y}
                        value={cropRect.h}
                        onChange={(e) => setCropRect((r) => ({ ...r, h: Number(e.target.value) }))}
                        className="w-full accent-[#FFD700]"
                      />
                    </label>
                  </div>
                  <button
                    onClick={() => {
                      setAppliedCrop(cropRect);
                      setCropMode(false);
                    }}
                    className="w-full py-2 rounded-lg bg-[#FFD700] text-black font-bold text-xs"
                  >
                    Aplicar Recorte
                  </button>
                </div>
              )}

              <div>
                <div className="flex justify-between text-[11px] font-mono text-zinc-400">
                  <span>Inclinación Fina</span>
                  <span className="text-[#FFD700]">{fineAngle}°</span>
                </div>
                <input
                  type="range"
                  min="-45"
                  max="45"
                  value={fineAngle}
                  onChange={(e) => setFineAngle(Number(e.target.value))}
                  className="w-full accent-[#FFD700]"
                />
              </div>
            </div>

            {/* Sliders: Brightness, Contrast, Saturation, Sharpness HD */}
            <div className="space-y-2.5 pt-2 border-t border-zinc-800">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#FFD700]" />
                <span>Ajustes HD &amp; Filtros Cinematográficos</span>
              </div>

              {[
                { label: 'Brillo', val: brightness, set: setBrightness, min: 40, max: 180, unit: '%' },
                { label: 'Contraste', val: contrast, set: setContrast, min: 50, max: 180, unit: '%' },
                { label: 'Saturación', val: saturation, set: setSaturation, min: 0, max: 200, unit: '%' },
                { label: 'Nitidez / Mejora HD', val: sharpness, set: setSharpness, min: 0, max: 100, unit: '%' },
              ].map((sl) => (
                <div key={sl.label}>
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-zinc-400">{sl.label}</span>
                    <span className="text-[#FFD700] tabular-nums">
                      {sl.val}
                      {sl.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={sl.min}
                    max={sl.max}
                    value={sl.val}
                    onChange={(e) => sl.set(Number(e.target.value))}
                    className="w-full accent-[#FFD700]"
                  />
                </div>
              ))}

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {(
                  [
                    { id: 'original', label: 'Original' },
                    { id: 'dorado', label: 'Cine Dorado' },
                    { id: 'noir', label: 'Noir Forense' },
                    { id: 'vintage', label: 'Vintage 70s' },
                    { id: 'frio', label: 'Drama Frío' },
                    { id: 'vibrante', label: 'Vibrante RD' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFilterPreset(f.id)}
                    className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition-colors ${
                      filterPreset === f.id
                        ? 'bg-[#FFD700] text-black border-[#FFD700]'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Eraser / Cleanup Brush */}
            <div className="space-y-2.5 pt-2 border-t border-zinc-800">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setEraserActive(!eraserActive)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
                    eraserActive
                      ? 'bg-[#FFD700] text-black border-[#FFD700]'
                      : 'bg-zinc-900 text-white border-zinc-700'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>{eraserActive ? 'Borrador Activo (Pinta en foto)' : 'Activar Borrador / Limpieza'}</span>
                </button>

                {strokes.length > 0 && (
                  <button
                    onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-800 text-xs text-zinc-200 flex items-center gap-1"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Deshacer</span>
                  </button>
                )}
              </div>

              {eraserActive && (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <select
                    value={eraserMode}
                    onChange={(e) => setEraserMode(e.target.value as 'heal' | 'erase_dark')}
                    className="bg-[#181818] border border-zinc-700 rounded px-2 py-1 text-xs text-white"
                  >
                    <option value="heal">Limpieza Suave</option>
                    <option value="erase_dark">Borrar a Fondo Oscuro</option>
                  </select>
                  <label className="flex items-center gap-2 text-[11px] text-zinc-400 flex-1">
                    <span>Pincel {eraserSize}px</span>
                    <input
                      type="range"
                      min="6"
                      max="60"
                      value={eraserSize}
                      onChange={(e) => setEraserSize(Number(e.target.value))}
                      className="flex-1 accent-[#FFD700]"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Free AI Enhance / HD Variant Generator */}
            <div className="p-3.5 rounded-xl bg-[#0D0D0D] border border-[#FFD700]/30 space-y-2.5">
              <div className="text-xs font-bold text-[#FFD700] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                <span>Mejorar Imagen o Crear Variante HD con IA Gratis</span>
              </div>
              <textarea
                rows={2}
                value={aiImagePrompt}
                onChange={(e) => setAiImagePrompt(e.target.value)}
                placeholder="Describe qué mejorar o qué personaje/escena HD generar..."
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
              />
              <button
                onClick={handleAiEnhanceOrGenerate}
                disabled={isGeneratingAi}
                className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black font-black text-xs flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isGeneratingAi ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Optimizando &amp; Generando HD...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Mejorar Imagen con IA (Pollinations HD)</span>
                  </>
                )}
              </button>
              {optimizedPromptNote && (
                <p className="text-[11px] font-mono text-zinc-400 leading-snug">{optimizedPromptNote}</p>
              )}
              {aiEnhancedUrl && (
                <div className="space-y-2 pt-2 border-t border-zinc-800">
                  <img
                    src={aiEnhancedUrl}
                    alt="Variante IA HD"
                    referrerPolicy="no-referrer"
                    className="w-full rounded-lg border border-zinc-700 object-cover max-h-44"
                  />
                  <button
                    onClick={() => {
                      setSourceUrl(aiEnhancedUrl);
                      setAppliedCrop(null);
                      setStrokes([]);
                    }}
                    className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                  >
                    Cargar esta Variante IA en el Lienzo
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Live HD Canvas & Exports */}
          <div className="lg:col-span-7 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
              <div className="text-xs font-mono text-zinc-400">
                {eraserActive
                  ? 'Modo Pincel Activo: arrastra sobre la imagen para limpiar'
                  : 'Vista Previa 100% HD en Tiempo Real'}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleSaveEditorProject}
                  className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-black flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Guardar Proyecto</span>
                </button>
                <button
                  onClick={() => handleDownloadEditor('png')}
                  className="min-h-[38px] px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PNG</span>
                </button>
                <button
                  onClick={() => handleDownloadEditor('jpg')}
                  className="min-h-[38px] px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JPG</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#070708] border border-zinc-800 p-3 flex items-center justify-center min-h-[380px]">
              {isLoadingImg ? (
                <div className="text-xs font-mono text-zinc-400 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#FFD700]" />
                  <span>Cargando imagen en alta resolución...</span>
                </div>
              ) : imgError ? (
                <div className="text-xs text-red-400 font-mono text-center p-6">{imgError}</div>
              ) : (
                <canvas
                  ref={editorCanvasRef}
                  onMouseDown={handleEditorPointerDown}
                  onMouseMove={handleEditorPointerMove}
                  onMouseUp={handleEditorPointerUp}
                  onMouseLeave={handleEditorPointerUp}
                  onTouchStart={handleEditorPointerDown}
                  onTouchMove={handleEditorPointerMove}
                  onTouchEnd={handleEditorPointerUp}
                  className={`max-w-full max-h-[540px] rounded-lg shadow-xl ${
                    eraserActive ? 'cursor-crosshair' : 'cursor-default'
                  }`}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                onClick={() => {
                  const dataUrl = exportEditorDataUrl('png' === 'png' ? 'image/png' : 'image/png');
                  if (!dataUrl) return;
                  const newId = `layer-${Date.now()}`;
                  setLayers((prev) => [
                    ...prev,
                    {
                      id: newId,
                      label: projectTitle || 'Foto Editada',
                      src: dataUrl,
                      x: 50,
                      y: 50,
                      scale: 0.7,
                      rotation: 0,
                      opacity: 1,
                      blendMode: 'source-over',
                      softPortraitMask: true,
                    },
                  ]);
                  setSelectedLayerId(newId);
                  setSubTab('composer');
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-white flex items-center gap-1.5"
              >
                <Layers className="w-4 h-4 text-[#FFD700]" />
                <span>Enviar al Compositor de Escenas</span>
              </button>

              {onSendToVideo && (
                <button
                  onClick={() => {
                    const dataUrl = exportEditorDataUrl('image/png');
                    if (dataUrl) onSendToVideo(dataUrl, projectTitle);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#FFD700]/40 text-xs font-bold text-[#FFD700] flex items-center gap-1.5"
                >
                  <Film className="w-4 h-4" />
                  <span>Darle Vida en Video (Cine/TV)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================= */}
      {/* SUBTAB 2: SCENE & CHARACTER COMPOSER (2+ IMAGES)  */}
      {/* ================================================= */}
      {subTab === 'composer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Multi-Layer & Art Direction Controls */}
          <div className="lg:col-span-5 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="space-y-2">
              <label className="block text-xs font-mono text-zinc-400">Título de la Composición / Escena:</label>
              <input
                type="text"
                value={compTitle}
                onChange={(e) => setCompTitle(e.target.value)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
              />
            </div>

            {/* Art Direction Templates */}
            <div className="space-y-2 pt-2 border-t border-zinc-800">
              <div className="text-xs font-bold text-white">Plantilla de Dirección de Arte</div>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(ART_TEMPLATES) as ArtTemplate[]).map((key) => {
                  const tpl = ART_TEMPLATES[key];
                  return (
                    <button
                      key={key}
                      onClick={() => setArtTemplate(key)}
                      className={`p-2.5 rounded-xl text-left border transition-colors ${
                        artTemplate === key
                          ? 'bg-[#FFD700]/15 border-[#FFD700] text-white'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#FFD700]">{tpl.name}</div>
                      <div className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5">{tpl.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {(['16:9', '9:16', '1:1'] as const).map((asp) => (
                  <button
                    key={asp}
                    onClick={() => setCompAspect(asp)}
                    className={`py-1.5 rounded-lg text-xs font-bold border ${
                      compAspect === asp
                        ? 'bg-[#FFD700] text-black border-[#FFD700]'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-800'
                    }`}
                  >
                    Formato {asp}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={sceneOverlayText}
                onChange={(e) => setSceneOverlayText(e.target.value)}
                placeholder="Texto cinematográfico en escena (opcional)..."
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
              />
            </div>

            {/* Add Character / Background Layers */}
            <div className="space-y-2.5 pt-2 border-t border-zinc-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">Capas en Escena ({layers.length})</span>
                <div className="flex flex-wrap gap-1.5">
                  <label className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-[#FFD700] text-black text-xs font-bold flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Subir Personaje/Foto</span>
                    <input type="file" accept="image/*" onChange={handleAddLayerUpload} className="hidden" />
                  </label>
                </div>
              </div>

              <select
                value=""
                onChange={(e) => {
                  const hit = BASA_ASSET_PRESETS.find((p) => p.url === e.target.value);
                  if (hit) {
                    const id = `layer-${Date.now()}`;
                    setLayers((prev) => [
                      ...prev,
                      {
                        id,
                        label: hit.label,
                        src: hit.url,
                        x: 50,
                        y: 50,
                        scale: 0.68,
                        rotation: 0,
                        opacity: 1,
                        blendMode: 'source-over',
                        softPortraitMask: true,
                      },
                    ]);
                    setSelectedLayerId(id);
                  }
                }}
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-[#FFD700]"
              >
                <option value="">+ Agregar Personaje o Fondo BASA (Pedro / Masú...)</option>
                {BASA_ASSET_PRESETS.map((p) => (
                  <option key={p.url} value={p.url}>
                    {p.label}
                  </option>
                ))}
              </select>

              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {layers.map((layer, idx) => (
                  <div
                    key={layer.id}
                    onClick={() => setSelectedLayerId(layer.id)}
                    className={`p-2 rounded-lg border flex items-center gap-2 cursor-pointer text-xs ${
                      selectedLayerId === layer.id
                        ? 'bg-[#FFD700]/15 border-[#FFD700] text-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    <img
                      src={getCanvasSafeImageUrl(layer.src)}
                      alt={layer.label}
                      className="w-8 h-8 rounded object-cover shrink-0"
                    />
                    <span className="flex-1 truncate font-medium">{layer.label}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (idx === layers.length - 1) return;
                        setLayers((prev) => {
                          const next = [...prev];
                          [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                          return next;
                        });
                      }}
                      title="Subir capa"
                      className="p-1 hover:text-[#FFD700]"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (idx === 0) return;
                        setLayers((prev) => {
                          const next = [...prev];
                          [next[idx], next[idx - 1]] = [next[idx - 1], next[idx]];
                          return next;
                        });
                      }}
                      title="Bajar capa"
                      className="p-1 hover:text-[#FFD700]"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {layers.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setLayers((prev) => prev.filter((l) => l.id !== layer.id));
                        }}
                        title="Eliminar capa"
                        className="p-1 text-zinc-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Selected Layer Transform Controls */}
            {selectedLayer && (
              <div className="p-3 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-2.5 text-xs">
                <div className="font-bold text-[#FFD700] truncate">Capa Activa: {selectedLayer.label}</div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] text-zinc-400">
                    Tamaño ({Math.round(selectedLayer.scale * 100)}%)
                    <input
                      type="range"
                      min="20"
                      max="220"
                      value={Math.round(selectedLayer.scale * 100)}
                      onChange={(e) =>
                        setLayers((prev) =>
                          prev.map((l) =>
                            l.id === selectedLayer.id ? { ...l, scale: Number(e.target.value) / 100 } : l
                          )
                        )
                      }
                      className="w-full accent-[#FFD700]"
                    />
                  </label>
                  <label className="text-[11px] text-zinc-400">
                    Opacidad ({Math.round(selectedLayer.opacity * 100)}%)
                    <input
                      type="range"
                      min="10"
                      max="100"
                      value={Math.round(selectedLayer.opacity * 100)}
                      onChange={(e) =>
                        setLayers((prev) =>
                          prev.map((l) =>
                            l.id === selectedLayer.id ? { ...l, opacity: Number(e.target.value) / 100 } : l
                          )
                        )
                      }
                      className="w-full accent-[#FFD700]"
                    />
                  </label>
                  <label className="text-[11px] text-zinc-400">
                    Rotación ({selectedLayer.rotation}°)
                    <input
                      type="range"
                      min="-45"
                      max="45"
                      value={selectedLayer.rotation}
                      onChange={(e) =>
                        setLayers((prev) =>
                          prev.map((l) =>
                            l.id === selectedLayer.id ? { ...l, rotation: Number(e.target.value) } : l
                          )
                        )
                      }
                      className="w-full accent-[#FFD700]"
                    />
                  </label>
                  <label className="text-[11px] text-zinc-400">
                    Modo de Mezcla
                    <select
                      value={selectedLayer.blendMode}
                      onChange={(e) =>
                        setLayers((prev) =>
                          prev.map((l) =>
                            l.id === selectedLayer.id
                              ? { ...l, blendMode: e.target.value as GlobalCompositeOperation }
                              : l
                          )
                        )
                      }
                      className="w-full bg-[#181818] border border-zinc-700 rounded px-2 py-1 text-[11px] text-white mt-0.5"
                    >
                      <option value="source-over">Normal</option>
                      <option value="screen">Iluminar (Screen)</option>
                      <option value="overlay">Superponer (Overlay)</option>
                      <option value="multiply">Multiplicar</option>
                    </select>
                  </label>
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-[11px] text-zinc-300">
                  <input
                    type="checkbox"
                    checked={selectedLayer.softPortraitMask}
                    onChange={(e) =>
                      setLayers((prev) =>
                        prev.map((l) =>
                          l.id === selectedLayer.id ? { ...l, softPortraitMask: e.target.checked } : l
                        )
                      )
                    }
                    className="accent-[#FFD700]"
                  />
                  <span>Recorte Circular Dorado para Personaje</span>
                </label>
              </div>
            )}

            {/* Recreate Scene AI Prompt */}
            <div className="p-3.5 rounded-xl bg-[#0D0D0D] border border-[#FFD700]/30 space-y-2">
              <div className="text-xs font-bold text-[#FFD700] flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4" />
                <span>Recrear Fondo / Escena con IA Gratis (Pollinations)</span>
              </div>
              <textarea
                rows={2}
                value={sceneAiPrompt}
                onChange={(e) => setSceneAiPrompt(e.target.value)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
              />
              <button
                onClick={handleRecreateSceneWithAi}
                disabled={isGeneratingSceneAi}
                className="w-full min-h-[40px] py-2 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isGeneratingSceneAi ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Recreando Escenario IA...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generar Escenario y Combinar</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right: Live Interactive Composer Canvas */}
          <div className="lg:col-span-7 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
              <div className="text-xs font-mono text-zinc-400">
                Arrastra sobre el lienzo para mover la capa seleccionada
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleSaveComposerProject}
                  className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-black flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Guardar Composición</span>
                </button>
                <button
                  onClick={() => {
                    const canvas = composerCanvasRef.current;
                    if (!canvas) return;
                    downloadProjectAsset(
                      {
                        id: 'comp-dl',
                        type: 'composition',
                        title: compTitle || 'escena_basa',
                        mediaDataUrl: canvas.toDataURL('image/png', 0.94),
                        createdAt: '',
                        updatedAt: '',
                      },
                      'png'
                    );
                  }}
                  className="min-h-[38px] px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar PNG</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#070708] border border-zinc-800 p-3 flex items-center justify-center min-h-[380px]">
              <canvas
                ref={composerCanvasRef}
                onMouseDown={handleComposerPointerDown}
                onMouseMove={handleComposerPointerMove}
                onMouseUp={handleComposerPointerUp}
                onMouseLeave={handleComposerPointerUp}
                onTouchStart={handleComposerPointerDown}
                onTouchMove={handleComposerPointerMove}
                onTouchEnd={handleComposerPointerUp}
                className="max-w-full max-h-[540px] rounded-lg shadow-xl cursor-move"
              />
            </div>

            {onSendToVideo && (
              <div className="flex justify-end">
                <button
                  onClick={() => {
                    const canvas = composerCanvasRef.current;
                    if (canvas) onSendToVideo(canvas.toDataURL('image/png', 0.94), compTitle);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#FFD700]/40 text-xs font-bold text-[#FFD700] flex items-center gap-1.5"
                >
                  <Film className="w-4 h-4" />
                  <span>Darle Vida en Video ("Cine/TV")</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
