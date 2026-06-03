import React, { useEffect, useState } from 'react';
import { GameSettings, SettingsManager } from '../lib/SettingsManager';
import { Volume2, VolumeX, ShieldAlert, Sparkles, Sliders, Laptop, Settings, Check, X, RotateCcw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface SettingsMenuProps {
  onClose: () => void;
}

export default function SettingsMenu({ onClose }: SettingsMenuProps) {
  const [settings, setSettings] = useState<GameSettings>(SettingsManager.getSettings());

  useEffect(() => {
    // Sync React component state with the shared settings instance
    const unsubscribe = SettingsManager.subscribe((newSettings) => {
      setSettings(newSettings);
    });
    return unsubscribe;
  }, []);

  const handleMusicVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    SettingsManager.updateSettings({ musicVolume: val });
  };

  const handleSfxVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    SettingsManager.updateSettings({ sfxVolume: val });
  };

  const toggleMusic = () => {
    const nextVal = settings.musicVolume > 0 ? 0 : 0.4;
    SettingsManager.updateSettings({ musicVolume: nextVal });
    SettingsManager.playSfx('beep');
  };

  const toggleSfx = () => {
    const nextVal = settings.sfxVolume > 0 ? 0 : 0.6;
    SettingsManager.updateSettings({ sfxVolume: nextVal });
    SettingsManager.playSfx('tink');
  };

  const handleGraphicsToggle = (mode: 'high' | 'low') => {
    SettingsManager.updateSettings({ graphicsMode: mode });
    SettingsManager.playSfx('beep');
  };

  const playTestSfx = (type: 'tink' | 'bell' | 'explosion' | 'beep' | 'waddle' | 'lava') => {
    SettingsManager.playSfx(type);
  };

  const resetToDefaults = () => {
    SettingsManager.updateSettings({
      musicVolume: 0.4,
      sfxVolume: 0.6,
      graphicsMode: 'high',
      serverUrlOverride: SettingsManager.getSettings().serverUrlOverride, // preserve or reset from default
    });
    // Play dual notification sound
    SettingsManager.playSfx('bell');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 15 }}
        transition={{ type: 'spring', damping: 25, stiffness: 350 }}
        className="relative w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl backdrop-blur-xl text-slate-100 flex flex-col gap-6"
      >
        {/* Header Title */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Settings className="w-5 h-5 animate-spin" style={{ animationDuration: '6s' }} />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight text-slate-200 uppercase flex items-center gap-1">
                SYSTEM SETTINGS
              </h2>
              <p className="text-[10px] text-slate-400 font-medium">Configure synthesizer soundscape & visual speedups</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-90 transition border border-slate-700 cursor-pointer text-slate-400 hover:text-slate-200"
            title="Close Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Setting options container */}
        <div className="flex flex-col gap-5">
          {/* Background Space-Melody Music volume controller */}
          <div className="flex flex-col gap-2.5 p-3.5 bg-slate-950/40 border border-slate-800/60 rounded-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                {settings.musicVolume > 0 ? (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                )}
                Space Ambient Music
              </span>
              <span className="text-[11px] font-mono font-bold text-indigo-400">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleMusic}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition duration-200 active:scale-95 ${
                  settings.musicVolume > 0
                    ? 'bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 border-emerald-500/25'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-400 border-slate-700'
                }`}
              >
                {settings.musicVolume > 0 ? 'Mute' : 'Unmute'}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.musicVolume}
                onChange={handleMusicVolumeChange}
                className="flex-1 accent-indigo-500 h-2 bg-slate-900 rounded-lg cursor-pointer border border-slate-800"
              />
            </div>
            <span className="text-[9px] text-slate-500 font-mono">
              💡 Procedural audio synthesizes an ethereal ambient sci-fi background track.
            </span>
          </div>

          {/* Sound effects volume controller */}
          <div className="flex flex-col gap-2.5 p-3.5 bg-slate-950/40 border border-slate-800/60 rounded-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                {settings.sfxVolume > 0 ? (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                )}
                Gameplay Audio SFX
              </span>
              <span className="text-[11px] font-mono font-bold text-indigo-400">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleSfx}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition duration-200 active:scale-95 ${
                  settings.sfxVolume > 0
                    ? 'bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 border-emerald-500/25'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-400 border-slate-700'
                }`}
              >
                {settings.sfxVolume > 0 ? 'Mute' : 'Unmute'}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.sfxVolume}
                onChange={handleSfxVolumeChange}
                className="flex-1 accent-indigo-500 h-2 bg-slate-900 rounded-lg cursor-pointer border border-slate-800"
              />
            </div>
            {/* Quick Sfx test panel built seamlessly inside Settings */}
            <div className="flex flex-col gap-1.5 pt-1.5 border-t border-slate-800/60">
              <span className="text-[9px] text-slate-500 uppercase font-black tracking-widest leading-none">🔊 Test Volume Leveler</span>
              <div className="flex flex-wrap gap-1">
                {[
                  { name: 'Pickaxe ⛏️', id: 'tink' },
                  { name: 'Voxel Step 👣', id: 'waddle' },
                  { name: 'Warning 🚨', id: 'beep' },
                  { name: 'Meeting Bell 🔔', id: 'bell' },
                  { name: 'Boom 💥', id: 'explosion' },
                ].map((sfx) => (
                  <button
                    key={sfx.id}
                    type="button"
                    onClick={() => playTestSfx(sfx.id as any)}
                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 text-[10px] rounded-lg transition active:scale-95 text-left truncate font-medium"
                  >
                    {sfx.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Graphics Quality selector */}
          <div className="flex flex-col gap-3 p-3.5 bg-slate-950/40 border border-slate-800/60 rounded-2xl">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Laptop className="w-4 h-4 text-indigo-400" />
              Viewport Rendering Quality
            </span>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleGraphicsToggle('high')}
                className={`flex gap-2.5 items-start text-left p-2.5 rounded-xl border transition cursor-pointer ${
                  settings.graphicsMode === 'high'
                    ? 'bg-indigo-600/10 border-indigo-500 text-indigo-200'
                    : 'bg-slate-900/50 border-slate-900 hover:bg-slate-900 text-slate-500'
                }`}
              >
                <div className={`w-4 h-4 mt-0.5 rounded-full border flex items-center justify-center text-[8px] ${
                  settings.graphicsMode === 'high' ? 'bg-indigo-600 border-indigo-400' : 'border-slate-700'
                }`}>
                  {settings.graphicsMode === 'high' && <Check className="w-3 h-3 text-white" />}
                </div>
                <div className="flex-1">
                  <p className="text-xs font-black">High Quality</p>
                  <p className="text-[9px] leading-tight text-slate-400 opacity-80 mt-0.5">
                    High shadow cascades, dense pixel-ratio rendering, and antialiasing.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleGraphicsToggle('low')}
                className={`flex gap-2.5 items-start text-left p-2.5 rounded-xl border transition cursor-pointer ${
                  settings.graphicsMode === 'low'
                    ? 'bg-indigo-600/10 border-indigo-500 text-indigo-200'
                    : 'bg-slate-900/50 border-slate-900 hover:bg-slate-900 text-slate-500'
                }`}
              >
                <div className={`w-4 h-4 mt-0.5 rounded-full border flex items-center justify-center text-[8px] ${
                  settings.graphicsMode === 'low' ? 'bg-indigo-600 border-indigo-400' : 'border-slate-700'
                }`}>
                  {settings.graphicsMode === 'low' && <Check className="w-3 h-3 text-white" />}
                </div>
                <div className="flex-1">
                  <p className="text-xs font-black">Low Quality (Eco)</p>
                  <p className="text-[9px] leading-tight text-slate-400 opacity-80 mt-0.5">
                    Flattens shadow maps, caps render scale, improves cross-device mobile frame rate.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Server Connection URL input (Fully functional over local networks or mobile) */}
          <div className="flex flex-col gap-2.5 p-3.5 bg-slate-950/40 border border-slate-800/60 rounded-2xl">
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-amber-500" />
              Multiplayer Server Host / IP
            </label>
            <div className="flex gap-2 font-sans">
              <input
                type="text"
                value={settings.serverUrlOverride}
                onChange={(e) => {
                  SettingsManager.updateSettings({ serverUrlOverride: e.target.value });
                }}
                placeholder="e.g. 192.168.1.100:3000"
                className="flex-1 bg-slate-950 text-slate-100 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  SettingsManager.updateSettings({ serverUrlOverride: window.location.host });
                  SettingsManager.playSfx('tink');
                }}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-705 text-[10px] uppercase font-bold text-slate-350 hover:text-slate-200 border border-slate-700 rounded-xl transition active:scale-95 cursor-pointer"
                title="Reset to local browser host"
              >
                Reset Host
              </button>
            </div>
            <p className="text-[9px] text-slate-500 leading-tight">
              💡 On mobile or native APK, connect to the playground's shared deployment backend <span className="text-slate-400 font-mono select-all">ais-dev-sn4euqdqmn5giesdnwgdu3-305405307409.asia-southeast1.run.app</span> or your local server IP.
            </p>
          </div>
        </div>

        {/* Global actions (Reset, Done) */}
        <div className="flex items-center justify-between border-t border-slate-800 pt-3 mt-1">
          <button
            onClick={resetToDefaults}
            className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 hover:text-slate-200 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>

          <button
            onClick={onClose}
            className="bg-indigo-600 hover:bg-indigo-500 active:scale-95 transition text-white font-black text-xs px-5 py-2.5 rounded-xl border-b-2 border-indigo-800 shadow"
          >
            DONE
          </button>
        </div>
      </motion.div>
    </div>
  );
}
