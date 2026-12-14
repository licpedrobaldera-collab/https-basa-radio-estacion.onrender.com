// Browser-native HTML5 Canvas + MediaRecorder Cinema & Music Video Exporter

export async function renderCinemaVideoWebm(options: {
  title: string;
  subtitle: string;
  posterUrl?: string;
  lyricsOrNarration?: string;
  moodColor?: string;
  durationMs?: number;
  aspect?: '16:9' | '9:16';
  onProgress?: (pct: number) => void;
}): Promise<{ videoUrl: string; mimeType: string }> {
  const isVertical = options.aspect === '9:16';
  const width = isVertical ? 720 : 1280;
  const height = isVertical ? 1280 : 720;
  const durationMs = options.durationMs || 8000;
  const accent = options.moodColor || '#FFD700';

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');

  // Preload poster image if provided
  let posterImg: HTMLImageElement | null = null;
  if (options.posterUrl) {
    posterImg = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = options.posterUrl!;
    });
  }

  const stream = canvas.captureStream(30);
  const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : MediaRecorder.isTypeSupported('video/webm')
    ? 'video/webm'
    : 'video/mp4';

  const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const lines = (options.lyricsOrNarration || options.subtitle)
    .split('\n')
    .filter((l) => l.trim().length > 0 && !l.startsWith('['));

  return new Promise((resolve, reject) => {
    recorder.onerror = (e) => reject(e);
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: preferredMime });
      const videoUrl = URL.createObjectURL(blob);
      resolve({ videoUrl, mimeType: preferredMime });
    };

    recorder.start(200);
    const startTime = performance.now();

    const drawFrame = () => {
      const elapsed = performance.now() - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      if (options.onProgress) options.onProgress(Math.round(progress * 100));

      // Background
      ctx.fillStyle = '#0A0A0A';
      ctx.fillRect(0, 0, width, height);

      // Slow cinematic Ken Burns zoom on poster
      if (posterImg) {
        ctx.save();
        const scale = 1.05 + progress * 0.12;
        const imgAspect = posterImg.width / posterImg.height;
        const canvasAspect = width / height;
        let drawW = width;
        let drawH = height;
        if (imgAspect > canvasAspect) {
          drawW = height * imgAspect;
        } else {
          drawH = width / imgAspect;
        }
        ctx.globalAlpha = 0.55;
        ctx.translate(width / 2, height / 2);
        ctx.scale(scale, scale);
        ctx.drawImage(posterImg, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      }

      // Vignette overlay
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, 'rgba(10,10,10,0.75)');
      grad.addColorStop(0.5, 'rgba(10,10,10,0.35)');
      grad.addColorStop(1, 'rgba(10,10,10,0.95)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Top brand badge
      ctx.fillStyle = accent;
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('BASA AUDIO VISUAL V11 ULTRA · PRODUCCIÓN ORIGINAL', 48, 56);

      // Equalizer animated bars
      const barCount = 32;
      const barWidth = (width - 96) / barCount;
      for (let i = 0; i < barCount; i++) {
        const wave = Math.abs(Math.sin(elapsed * 0.008 + i * 0.45)) * 75 + 15;
        ctx.fillStyle = i % 3 === 0 ? accent : 'rgba(255, 215, 0, 0.45)';
        ctx.fillRect(48 + i * barWidth, height - 160 - wave, barWidth - 4, wave);
      }

      // Main Title
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${isVertical ? 44 : 58}px sans-serif`;
      ctx.fillText(options.title.slice(0, 32), 48, height * 0.48);

      // Subtitle
      ctx.fillStyle = accent;
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(options.subtitle.slice(0, 58), 48, height * 0.55);

      // Active caption / lyrics line
      if (lines.length > 0) {
        const lineIdx = Math.floor(progress * lines.length) % lines.length;
        const activeLine = lines[lineIdx];
        ctx.fillStyle = 'rgba(0,0,0,0.78)';
        ctx.fillRect(40, height - 120, width - 80, 64);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.strokeRect(40, height - 120, width - 80, 64);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 24px sans-serif';
        ctx.fillText(activeLine.slice(0, 62), 60, height - 80);
      }

      // Progress bar bottom
      ctx.fillStyle = '#27272A';
      ctx.fillRect(0, height - 6, width, 6);
      ctx.fillStyle = accent;
      ctx.fillRect(0, height - 6, width * progress, 6);

      if (elapsed < durationMs) {
        requestAnimationFrame(drawFrame);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(drawFrame);
  });
}
