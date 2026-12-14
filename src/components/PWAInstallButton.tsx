import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-[#FFD700]/40 text-[#FFD700] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        title="Instalar App en Android, iPhone o Computadora"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Instalar App</span>
      </button>
    );
  }

  return (
    <>
      <button
        onClick={() => setShowGuide(true)}
        className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 hover:text-[#FFD700] text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        title="Ver en Android, iPhone o PC como App"
      >
        <Smartphone className="w-3.5 h-3.5 text-[#FFD700]" />
        <span className="hidden sm:inline">{isIOS ? 'App iPhone' : 'App Móvil'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#141414] border border-[#FFD700]/40 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white font-display flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#FFD700]" />
                Instalar BASA V11 ULTRA en tu Dispositivo
              </h3>
              <button
                onClick={() => setShowGuide(false)}
                className="p-1 text-zinc-400 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-zinc-300 leading-relaxed">
              <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                <div className="font-bold text-[#FFD700] flex items-center gap-1.5">
                  <Share className="w-4 h-4" />
                  iPhone / iPad (Safari):
                </div>
                <p>
                  1. Toca el botón <strong>Compartir</strong> (cuadro con flecha hacia arriba) en Safari.<br />
                  2. Desliza y toca <strong>Agregar a la pantalla de inicio</strong> <PlusSquare className="w-3.5 h-3.5 inline text-[#FFD700]" />.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1.5">
                <div className="font-bold text-emerald-400">
                  Android (Chrome) & Computadora:
                </div>
                <p>
                  Abre el menú del navegador (tres puntos) y toca <strong>Instalar aplicación</strong> o <strong>Agregar a pantalla principal</strong> para usar BASA TV & Radio a pantalla completa.
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black font-bold text-xs transition-colors"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed top-20 right-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      <span>Modo Sin Conexión · Reproduciendo caché local</span>
    </div>
  );
};
