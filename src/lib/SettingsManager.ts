import { PlayerColor } from '../types';

export function getDefaultServerUrl(): string {
  if (typeof window === 'undefined') return '';
  const isLocalHostOrCapacitor = 
    window.location.hostname === 'localhost' || 
    window.location.hostname === '127.0.0.1' || 
    window.location.protocol === 'file:' || 
    window.location.hostname.includes('capacitor');
  
  if (isLocalHostOrCapacitor) {
    // Return our live sandbox Dev App URL host so that it is functional immediately on any Android phone!
    return 'ais-dev-sn4euqdqmn5giesdnwgdu3-305405307409.asia-southeast1.run.app';
  }
  return window.location.host;
}

export interface GameSettings {
  musicVolume: number; // 0.0 to 1.0
  sfxVolume: number;   // 0.0 to 1.0
  graphicsMode: 'high' | 'low';
  serverUrlOverride: string;
}

const DEFAULT_SETTINGS: GameSettings = {
  musicVolume: 0.4,
  sfxVolume: 0.6,
  graphicsMode: 'high',
  serverUrlOverride: getDefaultServerUrl(),
};

type SettingsListener = (settings: GameSettings) => void;

class SettingsManagerClass {
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private listeners: Set<SettingsListener> = new Set();
  
  // Audio synthesis state for continuous procedural music
  private audioContext: AudioContext | null = null;
  private musicGainNode: GainNode | null = null;
  private isMusicPlaying = false;
  private nextChordTimeout: any = null;

  constructor() {
    this.loadSettings();

    // Browser events to automatically resume audio when user starts interacting
    if (typeof window !== 'undefined') {
      const resumeAudio = () => {
        this.resumeContext();
      };
      window.addEventListener('click', resumeAudio);
      window.addEventListener('touchstart', resumeAudio);
    }
  }

  private loadSettings() {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem('craft_betray_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        this.settings = {
          musicVolume: typeof parsed.musicVolume === 'number' ? parsed.musicVolume : DEFAULT_SETTINGS.musicVolume,
          sfxVolume: typeof parsed.sfxVolume === 'number' ? parsed.sfxVolume : DEFAULT_SETTINGS.sfxVolume,
          graphicsMode: parsed.graphicsMode === 'low' ? 'low' : 'high',
          serverUrlOverride: typeof parsed.serverUrlOverride === 'string' ? parsed.serverUrlOverride : DEFAULT_SETTINGS.serverUrlOverride,
        };
      }
    } catch (e) {
      console.warn('Failed to parse settings, using defaults', e);
    }
  }

  public getSettings(): GameSettings {
    return { ...this.settings };
  }

  public updateSettings(updates: Partial<GameSettings>) {
    this.settings = { ...this.settings, ...updates };
    
    // Save to local storage
    try {
      localStorage.setItem('craft_betray_settings', JSON.stringify(this.settings));
    } catch (e) {}

    // Instantly update current background music gain
    if (this.musicGainNode) {
      this.musicGainNode.gain.setTargetAtTime(this.settings.musicVolume * 0.15, this.getAudioContext().currentTime, 0.1);
    }

    // Notify listeners
    this.listeners.forEach((listener) => listener(this.settings));
  }

  public subscribe(listener: SettingsListener) {
    this.listeners.add(listener);
    // initial trigger
    listener(this.settings);
    return () => this.listeners.delete(listener);
  }

  // Get or initialize AudioContext lazily
  public getAudioContext(): AudioContext {
    if (!this.audioContext) {
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return this.audioContext;
  }

  private resumeContext() {
    const ctx = this.getAudioContext();
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        this.startBackgroundMusic();
      });
    } else {
      this.startBackgroundMusic();
    }
  }

  // Procedural, atmospheric space synth music generator
  public startBackgroundMusic() {
    if (this.isMusicPlaying) return;
    this.isMusicPlaying = true;

    const ctx = this.getAudioContext();
    this.musicGainNode = ctx.createGain();
    
    // We scale down the background volume slightly to make it an ambient backing pad
    this.musicGainNode.gain.setValueAtTime(this.settings.musicVolume * 0.15, ctx.currentTime);
    this.musicGainNode.connect(ctx.destination);

    // Ethereal chord triads (expressed as midi notes)
    // Plays soothing, cinematic sci-fi chord changes
    const chords: number[][] = [
      [48, 55, 60, 63, 67], // Cm9 (C, G, C, Eb, G)
      [46, 53, 58, 62, 65], // Bb9 (Bb, F, Bb, D, F)
      [45, 52, 57, 60, 64], // Am9 (A, E, A, C, E)
      [44, 51, 56, 60, 63], // Abmaj7 (Ab, Eb, Ab, C, Eb)
    ];

    let chordIndex = 0;

    const playNextBar = () => {
      if (!this.isMusicPlaying) return;
      const now = ctx.currentTime;
      const currentChord = chords[chordIndex];

      // Schedule notes for the current backing chord pad
      currentChord.forEach((note, index) => {
        // Create oscillator for atmospheric synth pad
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        osc.type = index % 2 === 0 ? 'triangle' : 'sine';
        
        // Convert midi note to frequency
        const freq = 440 * Math.pow(2, (note - 69) / 12);
        osc.frequency.setValueAtTime(freq, now);

        // Slow cinematic filter sweep
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(100 + (index * 80), now);
        filter.frequency.exponentialRampToValueAtTime(600 + Math.random() * 400, now + 3);
        filter.frequency.exponentialRampToValueAtTime(120, now + 7.5);

        // Long ambient synth envelope
        gain.gain.setValueAtTime(0, now);
        // stagger attack times to sound like an exquisite arpeggiator sweep
        gain.gain.linearRampToValueAtTime(0.12, now + 1.5 + (index * 0.2));
        gain.gain.setValueAtTime(0.12, now + 5.5);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 7.9);

        // Patch together
        osc.connect(filter);
        filter.connect(gain);
        if (this.musicGainNode) {
          gain.connect(this.musicGainNode);
        }

        osc.start(now);
        osc.stop(now + 8.0);
      });

      // Shift chord index
      chordIndex = (chordIndex + 1) % chords.length;

      // Repeat chord change every 8 seconds
      this.nextChordTimeout = setTimeout(playNextBar, 8000);
    };

    playNextBar();
  }

  public stopBackgroundMusic() {
    this.isMusicPlaying = false;
    if (this.nextChordTimeout) clearTimeout(this.nextChordTimeout);
    if (this.musicGainNode) {
      try {
        this.musicGainNode.disconnect();
      } catch (e) {}
      this.musicGainNode = null;
    }
  }

  // Unified synthesizer sound effects taking custom SFX levels into account
  public playSfx(type: 'tink' | 'bell' | 'explosion' | 'beep' | 'waddle' | 'lava') {
    try {
      const sfxVol = this.settings.sfxVolume;
      if (sfxVol <= 0) return; // fully muted SFX

      const ctx = this.getAudioContext();
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const now = ctx.currentTime;
      const sfxGain = ctx.createGain();
      sfxGain.gain.setValueAtTime(sfxVol, now);
      sfxGain.connect(ctx.destination);

      switch (type) {
        case 'tink': {
          // Steel strike on metallic ore
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(1300, now);
          osc.frequency.exponentialRampToValueAtTime(150, now + 0.12);
          
          gain.gain.setValueAtTime(0.25, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          
          osc.connect(gain);
          gain.connect(sfxGain);
          osc.start();
          osc.stop(now + 0.13);
          break;
        }
        case 'bell': {
          // Classic high-quality cathedral bell chime for meetings or spawns
          const f0 = 240;
          const ratios = [1, 1.4, 1.9, 2.2, 3.1, 4.0];
          ratios.forEach((ratio, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f0 * ratio, now);
            
            const volume = Math.max(0.01, 0.3 / (i + 1));
            gain.gain.setValueAtTime(volume, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
            
            osc.connect(gain);
            gain.connect(sfxGain);
            osc.start();
            osc.stop(now + 1.2);
          });
          break;
        }
        case 'beep': {
          // High alert UI click/warning squeal
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(1050, now);
          
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
          
          osc.connect(gain);
          gain.connect(sfxGain);
          osc.start();
          osc.stop(now + 0.09);
          break;
        }
        case 'explosion': {
          // Sub-heavy TNT explosion noise
          const bufferSize = ctx.sampleRate * 0.55;
          const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
          const data = buffer.getChannelData(0);
          for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
          }
          const noise = ctx.createBufferSource();
          noise.buffer = buffer;

          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(400, now);
          filter.frequency.exponentialRampToValueAtTime(20, now + 0.45);

          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.5, now);
          gain.gain.exponentialRampToValueAtTime(0.005, now + 0.52);

          noise.connect(filter);
          filter.connect(gain);
          gain.connect(sfxGain);
          noise.start();
          break;
        }
        case 'waddle': {
          // Cute squeaking footstep step frequency waddler
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(380, now);
          osc.frequency.exponentialRampToValueAtTime(650, now + 0.06);
          
          gain.gain.setValueAtTime(0.035, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
          
          osc.connect(gain);
          gain.connect(sfxGain);
          osc.start();
          osc.stop(now + 0.07);
          break;
        }
        case 'lava': {
          // Low frequency modular bubbling sound effect
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(65, now);
          osc.frequency.linearRampToValueAtTime(95, now + 0.2);
          osc.frequency.exponentialRampToValueAtTime(30, now + 0.4);

          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

          const bandpass = ctx.createBiquadFilter();
          bandpass.type = 'bandpass';
          bandpass.frequency.setValueAtTime(150, now);

          osc.connect(bandpass);
          bandpass.connect(gain);
          gain.connect(sfxGain);
          osc.start();
          osc.stop(now + 0.45);
          break;
        }
      }
    } catch (e) {
      console.warn('Procedural sound effect synthesis error', e);
    }
  }
}

export const SettingsManager = new SettingsManagerClass();
