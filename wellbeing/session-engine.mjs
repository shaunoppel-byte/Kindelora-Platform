// Pure timing foundation; no production routing or membership changes.
export const MAX_SESSION_SECONDS = 900;
export function breathingFrame(elapsed, { inhale = 4, exhale = 4, duration = 120 } = {}) {
  if (![elapsed, inhale, exhale, duration].every(Number.isFinite) || elapsed < 0 || inhale < 2 || inhale > 6 || exhale < 2 || exhale > 8 || duration <= 0 || duration > MAX_SESSION_SECONDS) throw new RangeError('Invalid session timing');
  if (elapsed >= duration) return { phase: 'complete', progress: 0, remaining: 0 };
  const position = elapsed % (inhale + exhale);
  const inward = position < inhale;
  return { phase: inward ? 'inhale' : 'exhale', progress: inward ? position / inhale : 1 - (position - inhale) / exhale, remaining: Math.ceil(duration - elapsed) };
}
export const guidance = Object.freeze({
  inhale: 'Breathe in gently, only as comfortably as you can.',
  exhale: 'Let your breath out naturally.',
  complete: 'Return to your own natural rhythm.',
  safety: 'You can stop at any time. Stop if you feel dizzy or uncomfortable.'
});
