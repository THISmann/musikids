export const BPM_MIN = 40;
export const BPM_MAX = 180;

export function clampBpm(bpm: number): number {
  return Math.max(BPM_MIN, Math.min(BPM_MAX, Math.round(bpm)));
}
