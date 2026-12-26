import { toast } from "sonner";

export function playSample(name: string, level = 70) {
  if (name === "none") return;
  if (!window.AudioContext) {
    toast.error("当前浏览器不支持提示音");
    return;
  }
  const context = new AudioContext();
  const values = name === "bell" ? [587, 880] : name === "pop" ? [630] : [494, 740, 988];
  values.forEach((frequency, i) => {
    const start = context.currentTime + i * 0.099;
    const wave = context.createOscillator();
    wave.frequency.setValueAtTime(frequency, start);
    const volume = context.createGain();
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.linearRampToValueAtTime(
      Math.max(0.001, Math.min(100, level) * 0.00065),
      start + 0.015,
    );
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
    wave.connect(volume).connect(context.destination);
    wave.start(start);
    wave.stop(start + 0.36);
  });
  window.setTimeout(() => void context.close(), 1000);
}
