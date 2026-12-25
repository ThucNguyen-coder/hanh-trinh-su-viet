/** Small things remembered on this computer. Losing them never breaks the game. */
function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function set(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Keyed by the lines themselves, so an edited dialogue counts as not seen (US-13 AC4). */
const seenKey = (userId: number | null, lines: { lineId: number; content: string }[]) =>
  `svh:seen:${userId ?? 'guest'}:${lines.map((l) => `${l.lineId}.${l.content.length}`).join('-')}`;

export const hasSeen = (userId: number | null, lines: { lineId: number; content: string }[]) =>
  get(seenKey(userId, lines)) !== null;
export const markSeen = (userId: number | null, lines: { lineId: number; content: string }[]) =>
  set(seenKey(userId, lines), '1');

export const hasSeenGuide = () => get('svh:guide') !== null;
export const markGuideSeen = () => set('svh:guide', '1');

export type Quality = 'low' | 'medium' | 'high';
export interface Settings {
  /** 0 to 100 */
  volume: number;
  muted: boolean;
  quality: Quality;
}
export const DEFAULT_SETTINGS: Settings = { volume: 50, muted: false, quality: 'medium' };

export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(get('svh:settings') ?? '{}') as Partial<Settings>;
    return {
      volume:
        typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 100
          ? saved.volume
          : DEFAULT_SETTINGS.volume,
      muted: saved.muted === true,
      quality: (['low', 'medium', 'high'] as const).includes(saved.quality as Quality)
        ? (saved.quality as Quality)
        : DEFAULT_SETTINGS.quality,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
/** false = applied now but not remembered (US-21 AC2). */
export const saveSettings = (settings: Settings) => set('svh:settings', JSON.stringify(settings));
