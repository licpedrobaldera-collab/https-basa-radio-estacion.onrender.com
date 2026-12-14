// Free AI Utilities (Modo Libre Sin Clave API por Defecto + Gemini Opcional)

const OPTIONAL_GEMINI_KEY_STORAGE = 'basa_optional_gemini_key';

export function getOptionalGeminiKey(): string {
  try {
    return localStorage.getItem(OPTIONAL_GEMINI_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setOptionalGeminiKey(key: string): void {
  try {
    const clean = key.trim();
    if (clean) {
      localStorage.setItem(OPTIONAL_GEMINI_KEY_STORAGE, clean);
    } else {
      localStorage.removeItem(OPTIONAL_GEMINI_KEY_STORAGE);
    }
  } catch {
    // ignore storage limits
  }
}

/**
 * Generates an AI image URL via Pollinations.ai free public endpoint (zero API key required).
 */
export function getPollinationsImageUrl(
  prompt: string,
  width = 1280,
  height = 720,
  seed?: number
): string {
  const cleanPrompt = prompt.trim() || 'cinematic portrait dramatic golden lighting 8k';
  const encoded = encodeURIComponent(cleanPrompt);
  const s = seed ?? Math.floor(Math.random() * 999999);
  return `https://image.pollinations.ai/prompt/${encoded}?width=${width}&height=${height}&seed=${s}&nologo=true`;
}

/**
 * Converts any external http(s) URL into a CORS-safe proxied URL so HTML5 Canvas
 * editing, filters, compositing, and PNG/JPG exports never suffer from tainted canvas errors.
 */
export function getCanvasSafeImageUrl(url: string): string {
  if (!url) return '';
  if (
    url.startsWith('/') ||
    url.startsWith('data:') ||
    url.startsWith('blob:')
  ) {
    return url;
  }
  if (/^https?:\/\//i.test(url)) {
    return `/api/proxy/image?url=${encodeURIComponent(url)}`;
  }
  return url;
}

/**
 * Calls free AI text/script engine (Pollinations.ai default via server endpoint, or optional Gemini key).
 */
export async function generateFreeAiText(
  prompt: string,
  fallbackText?: string
): Promise<{ text: string; engine: string }> {
  const customGeminiKey = getOptionalGeminiKey();
  try {
    const res = await fetch('/api/ai/free-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        customGeminiKey,
        fallbackText,
      }),
    });
    const data = await res.json();
    if (data.success && data.text) {
      return { text: data.text, engine: data.engine || 'pollinations-free' };
    }
  } catch {
    // try direct browser fallback to Pollinations
    try {
      const encoded = encodeURIComponent(prompt.slice(0, 1400));
      const direct = await fetch(`https://text.pollinations.ai/${encoded}`);
      if (direct.ok) {
        const txt = (await direct.text()).trim();
        if (txt) return { text: txt, engine: 'pollinations-direct' };
      }
    } catch {
      // fall through
    }
  }

  return {
    text:
      fallbackText ||
      `Guion y escena optimizada en alta definición para BASA Studio: ${prompt.slice(0, 160)}`,
    engine: 'local-fallback',
  };
}

// ==================================================
// Native Browser Free Voice / SpeechSynthesis Helpers
// ==================================================
export interface BrowserVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
}

export function listSpanishVoices(): BrowserVoiceOption[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices();
  const spanish = all.filter((v) => v.lang.toLowerCase().startsWith('es'));
  const list = spanish.length > 0 ? spanish : all;
  return list.map((v) => ({
    voiceURI: v.voiceURI,
    name: `${v.name} (${v.lang})`,
    lang: v.lang,
  }));
}

export function speakWithBrowserTts(
  text: string,
  options?: {
    voiceURI?: string;
    rate?: number;
    pitch?: number;
    onEnd?: () => void;
  }
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'es-DO';
  utter.rate = options?.rate ?? 1.0;
  utter.pitch = options?.pitch ?? 1.0;

  if (options?.voiceURI) {
    const match = window.speechSynthesis
      .getVoices()
      .find((v) => v.voiceURI === options.voiceURI);
    if (match) {
      utter.voice = match;
      utter.lang = match.lang;
    }
  }

  if (options?.onEnd) {
    utter.onend = options.onEnd;
    utter.onerror = options.onEnd;
  }
  window.speechSynthesis.speak(utter);
}

export function stopBrowserTts(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
