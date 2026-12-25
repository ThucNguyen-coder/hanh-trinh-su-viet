'use client';

import type {
  AdminAsset,
  AdminChapter,
  AdminScene,
  AdminSource,
  AnswerResult,
  AssetRef,
  SceneView,
  SourceView,
} from '@su-viet/shared';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import type { PlayBackend } from '@/components/game/backend';
import { LazyGame } from '@/components/game/lazy-game';
import { ExitLabelContext } from '@/components/game/screens';
import { RequireUser } from '@/components/site/session';
import { api, ApiError } from '@/lib/api';

const impossible = (message: string) => new ApiError(409, { code: 'PREVIEW_IMPOSSIBLE', message });

/**
 * Plays a draft inside the browser, from the data the editor may read anyway.
 * No play request is sent, so nobody's progress can change (US-30).
 */
export function previewBackend(chapterId: number): PlayBackend {
  let data: { chapter: AdminChapter; assets: AdminAsset[]; sources: AdminSource[] } | undefined;
  let mistakes: { endingId: number; title: string }[] = [];
  let retries = 0;

  const loaded = () => data!;
  const sourcesOf = (ids: number[]): SourceView[] =>
    loaded()
      .sources.filter((s) => ids.includes(s.sourceId))
      .map(({ usageCount: _, ...source }) => source);
  const assetOf = (scene: AdminScene): AssetRef => {
    const asset = loaded().assets.find((a) => a.assetId === scene.assetId);
    if (!asset) throw impossible(`Cảnh “${scene.title}” chưa có tài nguyên 3D.`);
    return { assetId: asset.assetId, type: asset.type, path: asset.path };
  };
  const preload = () => loaded().chapter.scenes.map(assetOf);
  const sceneView = (sceneId: number | null): SceneView => {
    const scene = loaded().chapter.scenes.find((s) => s.sceneId === sceneId);
    if (!scene) throw impossible('Chương chưa có cảnh bắt đầu. Thêm cảnh rồi chọn cảnh bắt đầu.');
    if (!scene.choicePoint) {
      throw impossible(`Cảnh “${scene.title}” chưa có điểm chọn nên không chơi tiếp được.`);
    }
    return {
      sceneId: scene.sceneId,
      chapterId,
      title: scene.title,
      asset: assetOf(scene),
      sources: sourcesOf(scene.sourceIds),
      lines: scene.lines.map(({ lineId, speaker, content }) => ({ lineId, speaker, content })),
      choicePoint: {
        choicePointId: scene.choicePoint.choicePointId,
        question: scene.choicePoint.question,
        options: scene.choicePoint.options.map(({ optionId, content }) => ({ optionId, content })),
      },
      preload: preload(),
    };
  };
  const answer = (optionId: number): AnswerResult => {
    const { scenes, endings } = loaded().chapter;
    const option = scenes
      .flatMap((s) => s.choicePoint?.options ?? [])
      .find((o) => o.optionId === optionId)!;
    if (option.isCorrect) {
      return option.nextSceneId === null
        ? { correct: true, completed: true }
        : { correct: true, completed: false, nextSceneId: option.nextSceneId };
    }
    const ending = endings.find((e) => e.endingId === option.endingId)!;
    const { endingId, title, consequence, explanation } = ending;
    mistakes.push({ endingId, title });
    const sources = sourcesOf(ending.sourceIds);
    return { correct: false, ending: { endingId, title, consequence, explanation, sources } };
  };

  return {
    mode: 'preview',
    userId: null,
    chapter: async () => {
      const [chapter, assets, sources] = await Promise.all([
        api.get<AdminChapter>(`/admin/chapters/${chapterId}`),
        api.get<AdminAsset[]>('/admin/assets'),
        api.get<AdminSource[]>('/admin/sources'),
      ]);
      data = { chapter, assets, sources };
      sceneView(chapter.startSceneId); // says why at once, before downloading anything
      return {
        chapterId,
        title: chapter.title,
        description: chapter.description,
        era: chapter.era,
        intro: chapter.intro,
        sources: sourcesOf(chapter.sourceIds),
        preload: preload(),
      };
    },
    status: () => Promise.resolve('none'),
    start: async () => {
      mistakes = [];
      retries = 0;
      return {
        chapterId,
        status: 'playing',
        atChoicePoint: false,
        contentUpdated: false,
        scene: sceneView(loaded().chapter.startSceneId),
      };
    },
    continue: () => Promise.reject(new Error('A preview has no save point')),
    scene: async (sceneId) => sceneView(sceneId),
    reach: () => Promise.resolve(),
    answer: async (_, optionId) => answer(optionId),
    retry: async () => {
      retries += 1;
    },
    summary: async () => {
      const { chapter } = loaded();
      const met = [...new Map(mistakes.map((m) => [m.endingId, m])).values()];
      return {
        title: chapter.title,
        summary: chapter.summary ?? 'Chương chưa có phần tóm tắt diễn biến thật.',
        sources: sourcesOf(chapter.sourceIds),
        wrongCount: mistakes.length,
        retryCount: retries,
        endings: met.map((m) => ({
          ...m,
          times: mistakes.filter((x) => x.endingId === m.endingId).length,
        })),
      };
    },
  };
}

export function PreviewPage({ chapterId }: { chapterId: number }) {
  const router = useRouter();
  const exit = useCallback(
    () => router.replace(`/quan-tri/chuong/${chapterId}`),
    [router, chapterId],
  );
  const backend = useMemo(() => previewBackend(chapterId), [chapterId]);
  return (
    <RequireUser roles={['editor', 'admin']}>
      <ExitLabelContext value="Về trang soạn chương">
        <LazyGame backend={backend} onExit={exit} />
      </ExitLabelContext>
    </RequireUser>
  );
}
