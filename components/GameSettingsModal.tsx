'use client';

import { useEffect, useState } from 'react';

export interface BoardSettings {
  largeText: boolean;
  largeButtons: boolean;
  highContrast: boolean;
}

export const DEFAULT_SETTINGS: BoardSettings = {
  largeText: false,
  largeButtons: false,
  highContrast: false,
};

const STORAGE_KEY = 'chinchon_settings';

export function loadSettings(): BoardSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<BoardSettings>;
    return {
      largeText: Boolean(parsed.largeText),
      largeButtons: Boolean(parsed.largeButtons),
      highContrast: Boolean(parsed.highContrast),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: BoardSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignorado si almacenamiento lleno
  }
}

interface GameSettingsModalProps {
  open: boolean;
  settings: BoardSettings;
  onChange: (s: BoardSettings) => void;
  onClose: () => void;
}

export function GameSettingsModal({ open, settings, onChange, onClose }: GameSettingsModalProps) {
  const [local, setLocal] = useState<BoardSettings>(settings);

  useEffect(() => {
    setLocal(settings);
  }, [settings]);

  if (!open) return null;

  const toggle = (key: keyof BoardSettings) => {
    const next = { ...local, [key]: !local[key] };
    setLocal(next);
    onChange(next);
    saveSettings(next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-3xl border border-emerald-700/80 bg-emerald-950 p-6 text-stone-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-emerald-800/80 pb-3">
          <h2 className="text-lg font-black text-white">Ajustes visuales</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-emerald-900/60 px-3 py-1 text-xs font-bold text-emerald-200 hover:bg-emerald-800"
          >
            ✕
          </button>
        </div>

        <p className="mt-3 text-xs text-emerald-200/80">
          Puedes cambiar esto en cualquier momento, incluso en plena partida.
        </p>

        <div className="mt-4 space-y-3">
          <label className="flex items-center justify-between rounded-2xl border border-emerald-800 bg-emerald-900/40 p-3.5 cursor-pointer">
            <div>
              <div className="text-sm font-bold text-white">Texto grande</div>
              <div className="text-xs text-emerald-300/70">Aumenta el tamaño de las letras</div>
            </div>
            <input
              type="checkbox"
              checked={local.largeText}
              onChange={() => toggle('largeText')}
              className="h-5 w-5 accent-amber-400 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between rounded-2xl border border-emerald-800 bg-emerald-900/40 p-3.5 cursor-pointer">
            <div>
              <div className="text-sm font-bold text-white">Botones grandes</div>
              <div className="text-xs text-emerald-300/70">Áreas táctiles más amplias para móvil</div>
            </div>
            <input
              type="checkbox"
              checked={local.largeButtons}
              onChange={() => toggle('largeButtons')}
              className="h-5 w-5 accent-amber-400 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between rounded-2xl border border-emerald-800 bg-emerald-900/40 p-3.5 cursor-pointer">
            <div>
              <div className="text-sm font-bold text-white">Alto contraste</div>
              <div className="text-xs text-emerald-300/70">Fondo más oscuro y bordes marcados</div>
            </div>
            <input
              type="checkbox"
              checked={local.highContrast}
              onChange={() => toggle('highContrast')}
              className="h-5 w-5 accent-amber-400 cursor-pointer"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-amber-400 py-3 text-xs font-extrabold text-stone-950 shadow-md transition hover:bg-amber-300"
        >
          Listo
        </button>
      </div>
    </div>
  );
}
