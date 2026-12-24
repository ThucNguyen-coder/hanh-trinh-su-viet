/**
 * Background sound of a scene. Real sound files do not exist yet, so a scene without
 * `ambientSound` gets a wave noise generated here. Adding the file to the scene data
 * replaces it, without changing code.
 */
export class AmbientSound {
  private context: AudioContext | undefined;
  private gain: GainNode | undefined;
  private element: HTMLAudioElement | undefined;
  private volume = 0;

  play(file: string | undefined): void {
    this.stop();
    try {
      if (file) {
        this.element = new Audio(file);
        this.element.loop = true;
        this.element.volume = this.volume;
        void this.element.play().catch(() => undefined);
      } else {
        this.waves();
      }
    } catch {
      // No sound device: the game works without sound.
    }
  }

  /** 0 to 1; 0 is silent */
  setVolume(volume: number): void {
    this.volume = volume;
    if (this.element) this.element.volume = volume;
    if (this.gain) this.gain.gain.value = volume * 0.25;
  }

  stop(): void {
    this.element?.pause();
    this.element = undefined;
    void this.context?.close().catch(() => undefined);
    this.context = undefined;
    this.gain = undefined;
  }

  private waves(): void {
    const context = new AudioContext();
    this.context = context;
    const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = new AudioBufferSourceNode(context, { buffer, loop: true });
    const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 420 });
    const swell = new GainNode(context, { gain: 0.6 });
    const slow = new OscillatorNode(context, { frequency: 0.12 });
    const depth = new GainNode(context, { gain: 0.35 });
    this.gain = new GainNode(context, { gain: this.volume * 0.25 });
    slow.connect(depth).connect(swell.gain);
    noise.connect(filter).connect(swell).connect(this.gain).connect(context.destination);
    noise.start();
    slow.start();
  }
}
