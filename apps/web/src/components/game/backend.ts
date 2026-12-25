import type {
  AnswerResult,
  FeedbackType,
  ChapterIntro,
  ChapterProgress,
  ChapterSummary,
  PlayState,
  ProgressStatus,
  SceneView,
  Trial,
  TrialResult,
} from '@su-viet/shared';
import { recordRetry } from './retry-outbox';
import { api } from '@/lib/api';

/**
 * Where the game gets its data. The screens are the same for a real game, the
 * guest trial and the editor preview; only this part differs.
 */
export interface Report {
  type: FeedbackType;
  message: string;
  sceneId?: number;
  endingId?: number;
}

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
  /** Sends feedback about the scene or ending on screen; absent where nobody can. */
  report?(report: Report): Promise<void>;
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
    report: (report) => api.post('/feedbacks', report),
  };
}

const nothing = () => Promise.resolve();
const notUsed = (): Promise<never> => Promise.reject(new Error('Not part of this mode'));

/**
 * One scene for guests (US-05). The server grades it but stores nothing, so
 * closing or reloading the page starts over.
 */
export function trialBackend(): PlayBackend {
  let trial: Promise<Trial> | undefined;
  return {
    mode: 'trial',
    userId: null,
    chapter: async () => {
      trial = api.get<Trial>('/trial');
      return (await trial).chapter;
    },
    status: () => Promise.resolve('none'),
    start: async () => {
      const { scene, chapter } = await (trial ?? api.get<Trial>('/trial'));
      return {
        chapterId: chapter.chapterId,
        status: 'playing',
        atChoicePoint: false,
        contentUpdated: false,
        scene,
      };
    },
    continue: notUsed,
    scene: notUsed,
    summary: notUsed,
    reach: nothing,
    retry: nothing,
    answer: async (_, optionId) => {
      const result = await api.post<TrialResult>('/trial/answer', { optionId });
      return result.correct ? { correct: true, completed: true } : result;
    },
  };
}
