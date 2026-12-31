export type Medal = 'bronze' | 'silver' | 'gold' | 'platinum';
export interface Run { time: number; moves: number; deaths: number; artefact: boolean; secret: boolean }
export interface Line { label: string; points: number; got: boolean }

export function score(run: Run, target: { time: number; moves: number }): { total: number; medal: Medal; lines: Line[] } {
  const line = (label: string, points: number, got: boolean): Line => ({ label, points, got });
  const lines = [
    line('Chamber escaped', 1000, true),
    line('Artefact found', 500, run.artefact),
    line('Without a fall', 500, run.deaths === 0),
    line(target.moves ? `Within ${target.moves} moves` : 'No moves wasted', 750, run.moves <= target.moves),
    line(`Under ${clock(target.time)}`, 1000, run.time <= target.time),
    ...(run.secret ? [line('Secret way found', 1500, true)] : []),
  ];
  const total = lines.reduce((n, l) => n + (l.got ? l.points : 0), 0);
  const medal: Medal = total >= 3750 ? 'platinum' : total >= 2750 ? 'gold' : total >= 2000 ? 'silver' : 'bronze';
  return { total, medal, lines };
}
export function clock(s: number): string {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}
