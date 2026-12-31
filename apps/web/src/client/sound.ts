/** A short click per key, made in the browser. Off unless the learner asks for it. */
let context: AudioContext | undefined;

export function playKeySound(wrong: boolean): void {
  try {
    context ??= new AudioContext();
    const now = context.currentTime;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(wrong ? 150 : 420, now);
    tone.frequency.exponentialRampToValueAtTime(wrong ? 90 : 180, now + 0.04);
    volume.gain.setValueAtTime(wrong ? 0.16 : 0.08, now);
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    tone.connect(volume).connect(context.destination);
    tone.start(now);
    tone.stop(now + 0.07);
  } catch {
    // No audio device. Typing goes on without sound.
  }
}
