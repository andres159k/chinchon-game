/** Efectos sintéticos con Web Audio API: sin archivos de audio ni descargas. */

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };

interface ToneOptions {
  type?: OscillatorType;
  gain?: number;
  endFreq?: number;
  delay?: number;
}

/** Motor de sonido compartido. El contexto se crea solo cuando se reproduce el primer efecto. */
export class SoundEngine {
  /** Alternable desde la interfaz (botón ON/OFF del HUD). */
  public muted = false;

  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  private tone(
    ctx: AudioContext,
    at: number,
    freq: number,
    duration: number,
    options: ToneOptions = {}
  ): void {
    const start = at + (options.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const peak = options.gain ?? 0.07;

    osc.type = options.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (options.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(1, options.endFreq),
        start + duration
      );
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private noise(
    ctx: AudioContext,
    at: number,
    duration: number,
    gainValue: number,
    filterFreq: number
  ): void {
    const frames = Math.floor(ctx.sampleRate * duration);
    if (frames <= 0) return;
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(at);
    source.stop(at + duration);
  }

  /** Respeta el estado 'suspended': reanuda antes de programar el sonido. */
  private run(effect: (ctx: AudioContext, at: number) => void): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => effect(ctx, ctx.currentTime))
        .catch(() => undefined);
      return;
    }
    effect(ctx, ctx.currentTime);
  }

  /** Fricción de carta al robar o al botar al burro. */
  playCardMove(isDiscard = false): void {
    this.run((ctx, at) => {
      this.noise(ctx, at, isDiscard ? 0.13 : 0.09, isDiscard ? 0.09 : 0.05, isDiscard ? 950 : 2200);
      this.tone(ctx, at, isDiscard ? 250 : 430, 0.11, {
        type: 'triangle',
        gain: 0.05,
        endFreq: isDiscard ? 150 : 570,
      });
    });
  }

  /** Acorde ascendente al bajar una combinación. */
  playMeld(): void {
    this.run((ctx, at) => {
      const notes = [392, 523.25, 659.25];
      notes.forEach((freq, i) => {
        this.tone(ctx, at, freq, 0.16, { type: 'triangle', gain: 0.06, delay: i * 0.075 });
      });
    });
  }

  /** Brillo especial cuando un mono vuelve a la mano. */
  playMonoRescue(): void {
    this.run((ctx, at) => {
      this.noise(ctx, at, 0.2, 0.035, 4200);
      [880, 1174.66, 1567.98].forEach((freq, i) => {
        this.tone(ctx, at, freq, 0.14, { type: 'sine', gain: 0.05, delay: i * 0.06 });
      });
    });
  }

  /** Tobogán cómico para el "menos 10". */
  playMenos10(): void {
    this.run((ctx, at) => {
      this.tone(ctx, at, 720, 0.55, { type: 'sawtooth', gain: 0.075, endFreq: 95 });
      this.tone(ctx, at, 180, 0.5, { type: 'sine', gain: 0.06, endFreq: 75 });
      this.noise(ctx, at + 0.45, 0.12, 0.05, 600);
    });
  }

  /** Cierre de ronda: acorde descendente. */
  private playRoundClosed(): void {
    this.run((ctx, at) => {
      [587.33, 440, 293.66].forEach((freq, i) => {
        this.tone(ctx, at, freq, 0.22, { type: 'triangle', gain: 0.055, delay: i * 0.09 });
      });
    });
  }

  /** Campanita cuando empieza tu turno. */
  playYourTurn(): void {
    this.run((ctx, at) => {
      this.tone(ctx, at, 659.25, 0.16, { type: 'sine', gain: 0.08 });
      this.tone(ctx, at, 987.77, 0.22, { type: 'sine', gain: 0.07, delay: 0.11 });
    });
  }

  /** Doble pitido suave que se repite si llevas 5 s sin moverte. */
  playReminder(): void {
    this.run((ctx, at) => {
      this.tone(ctx, at, 880, 0.09, { type: 'square', gain: 0.045 });
      this.tone(ctx, at, 880, 0.09, { type: 'square', gain: 0.045, delay: 0.16 });
    });
  }

  /** Reproduce un evento del motor por su nombre (DRAW_MAZO, MENOS_10, ...). */
  playByEvent(eventName: string): void {
    switch (eventName.trim().toUpperCase()) {
      case 'DRAW_MAZO':
        this.playCardMove(false);
        break;
      case 'DRAW_BURRO':
        this.playCardMove(false);
        break;
      case 'DISCARD_BURRO':
        this.playCardMove(true);
        break;
      case 'MELD_PLAYED':
        this.playMeld();
        break;
      case 'CARD_TRADED':
        this.playCardMove(false);
        break;
      case 'MONO_RESCUED':
        this.playMonoRescue();
        break;
      case 'MENOS_10':
        this.playMenos10();
        break;
      case 'ROUND_CLOSED':
        this.playRoundClosed();
        break;
      case 'ROUND_DEALT':
        this.playCardMove(false);
        break;
      case 'AUTO_PASS':
        this.playCardMove(true);
        break;
      case 'GAME_OVER':
        this.playMenos10();
        break;
      case 'TURN_REMINDER':
        this.playReminder();
        break;
      case 'YOUR_TURN':
        this.playYourTurn();
        break;
      default:
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
