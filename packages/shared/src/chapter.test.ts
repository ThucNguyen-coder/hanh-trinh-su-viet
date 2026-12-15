import { describe, expect, it } from 'vitest';
import { chapterSchema, type ChapterInput } from './chapter.js';

/** The sample chapter from PROJECT_BRIEF.md section 9. */
const bachDang938: ChapterInput = {
  slug: 'bach-dang-938',
  era: 'ngo-dinh-tien-le',
  title: 'Bạch Đằng 938',
  years: { start: 938, end: 938 },
  tiers: { cards: 'planned', roleplay: 'planned', game3d: 'prototype' },
  mechanic: 'tidal_ambush',
  mechanicConfig: {
    tideCycleSeconds: 120,
    highLevel: 1.0,
    lowLevel: 0.0,
    stakeSlots: 12,
    enemyShips: 8,
  },
  cardSlugs: [],
  dialogueRoot: 'bd938_intro',
};

const cardsOnlyChapter: ChapterInput = {
  slug: 'hung-vuong-au-lac',
  era: 'hung-vuong-au-lac',
  title: 'Hùng Vương, Âu Lạc',
  years: { start: -700, end: -179 },
  tiers: { cards: 'planned', roleplay: 'n/a', game3d: 'n/a' },
  mechanic: null,
};

function issuesOf(input: unknown) {
  const result = chapterSchema.safeParse(input);
  if (result.success) throw new Error('expected validation to fail');
  return result.error.issues;
}

describe('chapterSchema', () => {
  it('accepts the brief sample chapter', () => {
    const chapter = chapterSchema.parse(bachDang938);
    expect(chapter.mechanic).toBe('tidal_ambush');
    if (chapter.mechanic === 'tidal_ambush') {
      expect(chapter.mechanicConfig.stakeSlots).toBe(12);
    }
  });

  it('accepts a cards-only chapter with BCE years and fills defaults', () => {
    const chapter = chapterSchema.parse(cardsOnlyChapter);
    expect(chapter.cardSlugs).toEqual([]);
    expect(chapter.dialogueRoot).toBeNull();
    expect(chapter.mechanicConfig).toBeNull();
  });

  it('rejects a slug that is not kebab-case', () => {
    const issues = issuesOf({ ...bachDang938, slug: 'Bach Dang' });
    expect(issues[0]?.path).toEqual(['slug']);
  });

  it('rejects start year after end year', () => {
    const issues = issuesOf({ ...bachDang938, years: { start: 939, end: 938 } });
    expect(issues.map((i) => i.path.join('.'))).toContain('years.start');
  });

  it('rejects an unknown mechanic', () => {
    const issues = issuesOf({ ...bachDang938, mechanic: 'flying_dragons' });
    expect(issues[0]?.path).toEqual(['mechanic']);
  });

  it('rejects tidal_ambush config where high tide is not above low tide', () => {
    const issues = issuesOf({
      ...bachDang938,
      mechanicConfig: { ...(bachDang938.mechanicConfig as object), highLevel: 0, lowLevel: 0 },
    });
    expect(issues.map((i) => i.path.join('.'))).toContain('mechanicConfig.highLevel');
  });

  it('rejects tidal_ambush config with a missing field', () => {
    const partial: Record<string, unknown> = { ...(bachDang938.mechanicConfig as object) };
    delete partial.enemyShips;
    const issues = issuesOf({ ...bachDang938, mechanicConfig: partial });
    expect(issues.map((i) => i.path.join('.'))).toContain('mechanicConfig.enemyShips');
  });

  it('rejects unknown keys in mechanicConfig', () => {
    const issues = issuesOf({
      ...bachDang938,
      mechanicConfig: { ...(bachDang938.mechanicConfig as object), extra: 1 },
    });
    expect(issues.length).toBeGreaterThan(0);
  });

  it('requires a mechanic when the 3D tier is in progress', () => {
    const issues = issuesOf({
      ...cardsOnlyChapter,
      tiers: { cards: 'planned', roleplay: 'n/a', game3d: 'prototype' },
    });
    expect(issues.map((i) => i.path.join('.'))).toContain('mechanic');
  });

  it('rejects duplicate card slugs', () => {
    const issues = issuesOf({ ...bachDang938, cardSlugs: ['ngo-quyen', 'ngo-quyen'] });
    expect(issues.map((i) => i.path.join('.'))).toContain('cardSlugs.1');
  });

  it('rejects an invalid tier status', () => {
    const issues = issuesOf({
      ...bachDang938,
      tiers: { cards: 'finished', roleplay: 'planned', game3d: 'prototype' },
    });
    expect(issues[0]?.path).toEqual(['tiers', 'cards']);
  });
});
