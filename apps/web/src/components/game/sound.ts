import type { SceneFile } from '@su-viet/shared';

type Mood = NonNullable<SceneFile['mood']>;

/** Five-note scales in semitones above the base note, and how the plucks are spread. */
const MUSIC: Record<
  Mood,
  { base: number; scale: number[]; beat: number; rest: number; drum?: number[]; level: number }
> = {
  calm: { base: 220, scale: [0, 2, 5, 7, 9], beat: 0.62, rest: 0.42, level: 0.5 },
  sad: { base: 196, scale: [0, 3, 5, 7, 10], beat: 0.95, rest: 0.45, level: 0.5 },
  tense: {
    base: 147,
    scale: [0, 1, 5, 7, 8],
    beat: 0.8,
    rest: 0.5,
    drum: [1, 0, 0, 0],
    level: 0.45,
  },
  battle: {
    base: 147,
    scale: [0, 3, 5, 7, 10],
    beat: 0.27,
    rest: 0.45,
    drum: [1, 0, 0.5, 0.7, 1, 0, 0.6, 0.6],
    level: 0.4,
  },
  glory: {
    base: 262,
    scale: [0, 2, 4, 7, 9],
    beat: 0.5,
    rest: 0.3,
    drum: [1, 0, 0, 0.5, 0.8, 0, 0, 0],
    level: 0.5,
  },
};

/**
 * Sound of a scene. There are no recordings: wind, rain, water, fire, crickets and a
 * plucked string melody are all computed here, so nothing needs a licence. A scene
 * with `ambientSound` plays that file instead of the computed noise.
 */
export class AmbientSound {
  private context: AudioContext | undefined;
  private output: GainNode | undefined;
  private element: HTMLAudioElement | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private volume = 0;

  play(scene: Pick<SceneFile, 'ambientSound' | 'noise' | 'mood'>): void {
    this.stop();
    try {
      if (scene.ambientSound) {
        this.element = new Audio(scene.ambientSound);
        this.element.loop = true;
        this.element.volume = this.volume;
        void this.element.play().catch(() => undefined);
      }
      const context = new AudioContext();
      this.context = context;
      this.output = new GainNode(context, { gain: this.volume });
      this.output.connect(context.destination);
      if (!scene.ambientSound) this.noise(context, this.output, scene.noise);
      if (scene.mood) this.music(context, this.output, scene.mood);
    } catch {
      // No sound device: the game works without sound.
    }
  }

  /** 0 to 1; 0 is silent */
  setVolume(volume: number): void {
    this.volume = volume;
    if (this.element) this.element.volume = volume;
    if (this.output) this.output.gain.value = volume;
  }

  stop(): void {
    clearInterval(this.timer);
    this.element?.pause();
    this.element = undefined;
    void this.context?.close().catch(() => undefined);
    this.context = undefined;
    this.output = undefined;
  }

  private noise(context: AudioContext, output: AudioNode, kind: SceneFile['noise']): void {
    const settings = {
      water: { type: 'lowpass', frequency: 420, gain: 0.15, depth: 0.09, speed: 0.12 },
      wind: { type: 'bandpass', frequency: 260, gain: 0.16, depth: 0.12, speed: 0.07 },
      rain: { type: 'highpass', frequency: 1500, gain: 0.07, depth: 0.015, speed: 0.2 },
      night: { type: 'lowpass', frequency: 240, gain: 0.06, depth: 0.03, speed: 0.09 },
      fire: { type: 'lowpass', frequency: 300, gain: 0.16, depth: 0.06, speed: 0.6 },
    } as const;
    const { type, frequency, gain, depth, speed } = settings[kind];
    const buffer = this.fill(context, 4, () => Math.random() * 2 - 1);
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    const filter = new BiquadFilterNode(context, { type, frequency });
    const swell = new GainNode(context, { gain });
    const slow = new OscillatorNode(context, { frequency: speed });
    slow.connect(new GainNode(context, { gain: depth })).connect(swell.gain);
    source.connect(filter).connect(swell).connect(output);
    source.start();
    slow.start();
    if (kind === 'night') {
      // Crickets: short trills with pauses.
      const chirps = this.fill(context, 3, (t) => {
        const trill = Math.max(0, Math.sin(t * 2 * Math.PI * 24)) * (t % 1 < 0.45 ? 1 : 0);
        return Math.sin(t * 2 * Math.PI * 4300) * trill * 0.022;
      });
      const crickets = new AudioBufferSourceNode(context, { buffer: chirps, loop: true });
      crickets.connect(output);
      crickets.start();
    }
    if (kind === 'fire') {
      let crack = 0;
      const crackle = this.fill(context, 5, () => {
        if (Math.random() < 0.00022) crack = 0.35 * Math.random();
        crack *= 0.985;
        return (Math.random() * 2 - 1) * crack;
      });
      const wood = new AudioBufferSourceNode(context, { buffer: crackle, loop: true });
      wood.connect(output);
      wood.start();
    }
  }

  /** A melody that wanders over a five-note scale, never twice the same. */
  private music(context: AudioContext, output: AudioNode, mood: Mood): void {
    const { base, scale, beat, rest, drum, level } = MUSIC[mood];
    const hall = new ConvolverNode(context, {
      buffer: this.fill(context, 2.2, (t) => (Math.random() * 2 - 1) * Math.exp(-t * 2.6)),
    });
    const dry = new GainNode(context, { gain: level * 0.5 });
    dry.connect(output);
    dry
      .connect(hall)
      .connect(new GainNode(context, { gain: 0.35 }))
      .connect(output);
    const strings = new Map<number, AudioBuffer>();
    const pluck = (step: number, at: number, loud: number) => {
      const octave = Math.floor(step / scale.length);
      const note = scale[((step % scale.length) + scale.length) % scale.length] ?? 0;
      const frequency = base * 2 ** (octave + note / 12);
      let buffer = strings.get(step);
      if (!buffer) strings.set(step, (buffer = this.string(context, frequency)));
      const source = new AudioBufferSourceNode(context, { buffer });
      source.connect(new GainNode(context, { gain: loud })).connect(dry);
      source.start(at);
    };
    const hit = (at: number, loud: number) => {
      const tone = new OscillatorNode(context, { frequency: 105 });
      tone.frequency.setValueAtTime(105, at);
      tone.frequency.exponentialRampToValueAtTime(48, at + 0.22);
      const body = new GainNode(context, { gain: 0 });
      body.gain.setValueAtTime(loud * 0.8, at);
      body.gain.exponentialRampToValueAtTime(0.001, at + 0.55);
      tone.connect(body).connect(dry);
      tone.start(at);
      tone.stop(at + 0.6);
    };
    let next = context.currentTime + 0.8;
    let count = 0;
    let step = 2;
    // Notes are planned a little ahead; timers alone are not exact enough for music.
    this.timer = setInterval(() => {
      if (context.state !== 'running') next = Math.max(next, context.currentTime + 0.2);
      while (next < context.currentTime + 0.6) {
        const loud = drum?.[count % drum.length] ?? 0;
        if (loud) hit(next, loud);
        const phrase = count % 16;
        if (phrase === 0) pluck(-scale.length, next, 0.5); // a low note opens each phrase
        if (phrase < 13 && Math.random() > rest) {
          step = Math.min(Math.max(step + Math.floor(Math.random() * 5) - 2, -2), 7);
          pluck(phrase === 12 ? 0 : step, next, 0.45 + Math.random() * 0.3);
        }
        next += beat;
        count += 1;
      }
    }, 200);
  }

  /** A plucked string: a burst of noise going round in a loop that loses its high tones. */
  private string(context: AudioContext, frequency: number): AudioBuffer {
    const length = Math.round(context.sampleRate / frequency);
    const loop = Array.from({ length }, () => Math.random() * 2 - 1);
    let i = 0;
    return this.fill(context, 2.4, (t) => {
      const now = loop[i % length]!;
      loop[i % length] = (now + loop[(i + 1) % length]!) * 0.4985;
      i += 1;
      return now * Math.min(1, (2.4 - t) * 4);
    });
  }

  private fill(context: AudioContext, seconds: number, value: (t: number) => number): AudioBuffer {
    const { sampleRate } = context;
    const buffer = context.createBuffer(1, Math.round(sampleRate * seconds), sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = value(i / sampleRate);
    return buffer;
  }
}
