import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  chapterCreateSchema,
  chapterUpdateSchema,
  choicePointSchema,
  dialoguesSchema,
  endingSchema,
  sceneSchema,
  sourceSchema,
  type OptionTarget,
} from '@su-viet/shared';
import type { ContentService } from '../admin/content.service.js';

/** Readable form of a chapter: items refer to each other by key instead of id. */
export interface ChapterSeed {
  chapter: {
    title: string;
    description: string;
    era: string;
    intro: string;
    summary: string;
    sources: string[];
  };
  sources: Record<string, { title: string; author: string; year: string; pageOrUrl: string }>;
  endings: Record<
    string,
    {
      title: string;
      consequence: string;
      explanation: string;
      sources: string[];
      needsCheck?: boolean;
    }
  >;
  scenes: {
    key: string;
    title: string;
    asset: { name: string; path: string };
    sources: string[];
    lines: { speaker: string | null; content: string; sources: string[]; needsCheck?: boolean }[];
    question: string;
    options: {
      content: string;
      sources: string[];
      needsCheck?: boolean;
      /** A right option: key of the next scene, or "end". */
      next?: string;
      /** A wrong option: key of the ending. */
      ending?: string;
    }[];
  }[];
  comingSoon?: { title: string; era: string; description: string }[];
}

function need<T>(map: Record<string, T>, key: string, what: string): T {
  const value = map[key];
  if (value === undefined) throw new Error(`Seed: unknown ${what} "${key}"`);
  return value;
}

export function readSeed(file: string): ChapterSeed {
  return JSON.parse(readFileSync(file, 'utf8')) as ChapterSeed;
}

/**
 * Loads a chapter through the same service, rules and procedures as the editors'
 * screens. Does nothing when a chapter with that title already exists, so edits
 * made in the admin area are never overwritten.
 */
export async function seedChapter(
  content: ContentService,
  seed: ChapterSeed,
  options: { publicDir: string; publishAs: number | null },
): Promise<{ chapterId: number; created: boolean }> {
  const existing = await content.listChapters();
  const found = existing.find((c) => c.title === seed.chapter.title);
  if (found) return { chapterId: found.chapterId, created: false };

  const sourceIds: Record<string, number> = {};
  const known = await content.listSources();
  for (const [key, source] of Object.entries(seed.sources)) {
    const same = known.find((s) => s.title === source.title && s.pageOrUrl === source.pageOrUrl);
    sourceIds[key] =
      same?.sourceId ?? (await content.saveSource(null, sourceSchema.parse(source))).sourceId;
  }
  const evidence = (item: { sources: string[]; needsCheck?: boolean }) => ({
    sourceIds: item.sources.map((key) => need(sourceIds, key, 'source')),
    needsCheck: item.needsCheck ?? false,
  });

  const { chapterId } = await content.createChapter(chapterCreateSchema.parse(seed.chapter));
  await content.updateChapter(
    chapterId,
    chapterUpdateSchema.parse({ ...seed.chapter, ...evidence(seed.chapter) }),
  );

  const endingIds: Record<string, number> = {};
  for (const [key, ending] of Object.entries(seed.endings)) {
    const input = endingSchema.parse({ ...ending, ...evidence(ending) });
    endingIds[key] = (await content.saveEnding({ chapterId }, input)).endingId;
  }

  // Every scene first, so options can point forward.
  const sceneIds: Record<string, number> = {};
  for (const scene of seed.scenes) {
    const { assetId } = await content.registerAsset({
      ...scene.asset,
      type: scene.asset.path.endsWith('.glb') ? 'glb' : 'scene-json',
      sizeBytes: statSync(join(options.publicDir, scene.asset.path)).size,
    });
    const input = sceneSchema.parse({ title: scene.title, assetId, ...evidence(scene) });
    sceneIds[scene.key] = (await content.saveScene({ chapterId }, input)).sceneId;
  }
  for (const scene of seed.scenes) {
    const sceneId = need(sceneIds, scene.key, 'scene');
    await content.saveDialogues(
      sceneId,
      dialoguesSchema.parse({ lines: scene.lines.map((l) => ({ ...l, ...evidence(l) })) }),
    );
    const target = (o: (typeof scene.options)[number]): OptionTarget => {
      if (o.ending) return { type: 'ending', endingId: need(endingIds, o.ending, 'ending') };
      if (o.next === 'end') return { type: 'end' };
      return { type: 'scene', sceneId: need(sceneIds, o.next ?? '', 'scene') };
    };
    await content.saveChoicePoint(
      sceneId,
      choicePointSchema.parse({
        question: scene.question,
        options: scene.options.map((o) => ({
          content: o.content,
          isCorrect: !o.ending,
          target: target(o),
          ...evidence(o),
        })),
      }),
    );
  }

  for (const soon of seed.comingSoon ?? []) {
    const created = await content.createChapter(chapterCreateSchema.parse(soon));
    await content.setVisibility(created.chapterId, 'soon');
  }
  // Publishing runs every check of US-68: flagged or unsourced content stops here.
  if (options.publishAs !== null) await content.publish(chapterId, options.publishAs);
  return { chapterId, created: true };
}
