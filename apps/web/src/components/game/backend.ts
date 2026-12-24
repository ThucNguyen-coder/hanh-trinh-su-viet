import type {
  AnswerResult,
  ChapterIntro,
  ChapterProgress,
  ChapterSummary,
  PlayState,
  ProgressStatus,
  SceneView,
} from '@su-viet/shared';
import { recordRetry } from './retry-outbox';
import { api } from '@/lib/api';

/**
 * Where the game gets its data. The screens are the same for a real game, the
 * guest trial and the editor preview; only this part differs.
 */
export interface PlayBackend {
  mode: 'play' | 'trial' | 'preview';
  /** null for guests */
  userId: number | null;
  chapter(): Promise<ChapterIntro>;
  status(): Promise<ProgressStatus | 'none'>;
  start(): Promise<PlayState>;
  continue(): Promise<PlayState>;
  scene(sceneId: number): Promise<SceneView>;
  /** Saves "the player is at this choice point". */
  reach(choicePointId: number): Promise<void>;
  answer(choicePointId: number, optionId: number, requestKey: string): Promise<AnswerResult>;
  /** Never fails: what cannot be sent now is sent later. */
  retry(choicePointId: number, requestKey: string): Promise<void>;
  summary(): Promise<ChapterSummary>;
}

export function serverBackend(chapterId: number, userId: number): PlayBackend {
  return {
    mode: 'play',
    userId,
    chapter: () => api.get(`/chapters/${chapterId}`),
    status: async () =>
      (await api.get<ChapterProgress[]>('/me/progress')).find((p) => p.chapterId === chapterId)
        ?.status ?? 'none',
    start: () => api.post(`/chapters/${chapterId}/start`),
    continue: () => api.post(`/chapters/${chapterId}/continue`),
    scene: (sceneId) => api.get(`/scenes/${sceneId}`),
    reach: (id) => api.post(`/choice-points/${id}/reach`),
    answer: (id, optionId, requestKey) =>
      api.post(`/choice-points/${id}/answer`, { optionId, requestKey }),
    retry: (choicePointId, requestKey) => recordRetry({ userId, choicePointId, requestKey }),
    summary: () => api.get(`/chapters/${chapterId}/summary`),
  };
}
