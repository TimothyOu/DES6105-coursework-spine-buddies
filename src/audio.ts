interface VoiceSettings {
  frequency: number;
  shape: OscillatorType;
}

interface Voice {
  oscillator: OscillatorNode;
  gain: GainNode;
  filter: BiquadFilterNode;
  settings: VoiceSettings;
  activity: number;
}

const VOICE_SETTINGS: readonly VoiceSettings[] = [
  { frequency: 523.25, shape: 'sine' },
  { frequency: 329.63, shape: 'triangle' },
  { frequency: 130.81, shape: 'triangle' },
  { frequency: 65.41, shape: 'sine' },
];

export function createAudio() {
  let context: AudioContext | undefined;
  let voices: Voice[] = [];
  let muted = false;

  function resumeAudio(): AudioContext | undefined {
    const Audio = window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return;

    try {
      context ??= new Audio();
      if (context.state !== 'running') void context.resume().catch(() => {});
      return context;
    } catch {
      // The controls and visuals can run when Web Audio is unavailable.
      return undefined;
    }
  }

  function init() {
    const audio = resumeAudio();
    if (!audio || voices.length) return;

    try {
      voices = VOICE_SETTINGS.map((settings) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const filter = audio.createBiquadFilter();
        oscillator.type = settings.shape;
        oscillator.frequency.value = settings.frequency;
        filter.type = 'lowpass';
        filter.frequency.value = 1400;
        gain.gain.value = 0;
        oscillator.connect(filter).connect(gain).connect(audio.destination);
        oscillator.start();
        return { oscillator, gain, filter, settings, activity: 0 };
      });
    } catch {
      // Closing the context releases voices created before initialization failed.
      dispose();
    }
  }

  function play(index: number, stretch: number, flex: number) {
    const settings = VOICE_SETTINGS[index];
    if (!settings) return;
    const audio = resumeAudio();
    if (!audio) return;

    try {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const time = audio.currentTime;
      oscillator.type = settings.shape;
      oscillator.frequency.setValueAtTime(settings.frequency * 2 ** (stretch * 0.5 + flex * 0.2), time);
      if (index === 3) oscillator.frequency.exponentialRampToValueAtTime(35, time + 0.18);
      gain.gain.setValueAtTime(0.13, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.5);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start();
      oscillator.stop(time + 0.51);
    } catch {
      // A failed note must not interrupt the score or animation.
    }
  }

  function drive(speed: readonly number[], target: readonly number[], stretch: readonly number[]) {
    if (!context) return [];
    const time = context.currentTime;
    return voices.map((voice, index) => {
      const movement = Math.min(1, Math.max(0, (speed[index] ?? 0) - 0.1) / 1.7);
      voice.activity = voice.activity * 0.75 + movement * 0.25;
      const pitchShift = (target[index] ?? 0) * 0.5 + (stretch[index] ?? 0) * 0.4;
      const frequency = voice.settings.frequency * 2 ** pitchShift;
      voice.oscillator.frequency.setTargetAtTime(frequency, time, 0.07);
      voice.gain.gain.setTargetAtTime(muted ? 0 : voice.activity * 0.075, time, 0.09);
      voice.filter.frequency.setTargetAtTime(500 + voice.activity * 2500, time, 0.08);
      return { activity: voice.activity, frequency };
    });
  }

  function silence() {
    if (!context) return;
    const time = context.currentTime;
    for (const voice of voices) {
      voice.gain.gain.setTargetAtTime(0, time, 0.08);
      voice.activity = 0;
    }
  }

  function setMuted(value: boolean) {
    muted = value;
    if (muted) silence();
  }

  function dispose() {
    if (!context) return;
    void context.close().catch(() => {});
    context = undefined;
    voices = [];
  }

  return { init, play, drive, silence, setMuted, dispose };
}
