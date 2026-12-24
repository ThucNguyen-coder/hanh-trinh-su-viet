import type { FeedbackStatus, FeedbackType, Role, Visibility } from './schemas.js';

/** Every error answer of the API has this shape. */
export interface ApiErrorBody {
  code: string;
  /** Vietnamese text that can be shown to the user as is. */
  message: string;
  /** Validation errors per field, e.g. { email: '...', 'options.0.content': '...' } */
  fields?: Record<string, string>;
  /** Extra data, e.g. the list of places still using a source. */
  details?: unknown;
}

export interface SessionUser {
  userId: number;
  displayName: string;
  email: string;
  role: Role;
}

export interface ChapterListItem {
  chapterId: number;
  title: string;
  era: string;
  visibility: Extract<Visibility, 'open' | 'soon'>;
  /** Absent for chapters that are coming soon. */
  description: string | null;
}

export type ProgressStatus = 'playing' | 'completed';
export interface ChapterProgress {
  chapterId: number;
  status: ProgressStatus;
}

export interface SourceView {
  sourceId: number;
  title: string;
  author: string | null;
  year: string | null;
  pageOrUrl: string;
}

export interface AssetRef {
  assetId: number;
  type: 'scene-json' | 'glb';
  path: string;
}

export interface ChapterIntro {
  chapterId: number;
  title: string;
  description: string;
  era: string;
  intro: string | null;
  sources: SourceView[];
  preload: AssetRef[];
}

/** Scene data for the player. Must never contain answers or endings (BR-08). */
export interface SceneView {
  sceneId: number;
  chapterId: number;
  title: string;
  asset: AssetRef;
  sources: SourceView[];
  lines: { lineId: number; speaker: string | null; content: string }[];
  choicePoint: {
    choicePointId: number;
    question: string;
    options: { optionId: number; content: string }[];
  };
  preload: AssetRef[];
}

export interface PlayState {
  chapterId: number;
  status: ProgressStatus;
  /** Set when the player had already reached the choice point of this scene. */
  atChoicePoint: boolean;
  /** The chapter was edited and the save point had to move (US-10 AC3). */
  contentUpdated: boolean;
  /** null when the chapter is completed */
  scene: SceneView | null;
}

export interface EndingView {
  endingId: number;
  title: string;
  consequence: string;
  explanation: string;
  sources: SourceView[];
}

export type AnswerResult =
  | { correct: true; completed: false; nextSceneId: number }
  | { correct: true; completed: true }
  | { correct: false; ending: EndingView };

export interface ChapterSummary {
  title: string;
  summary: string;
  sources: SourceView[];
  wrongCount: number;
  retryCount: number;
  endings: { endingId: number; title: string; times: number }[];
}

// ---------------------------------------------------------------- authoring
export type ChapterStatus = 'draft' | 'pending' | 'published';

export interface AdminChapterRow {
  chapterId: number;
  title: string;
  era: string;
  sortOrder: number;
  visibility: Visibility;
  status: ChapterStatus;
  sceneCount: number;
}

interface Evidence {
  needsCheck: boolean;
  sourceIds: number[];
}

export interface AdminOption extends Evidence {
  optionId: number;
  content: string;
  isCorrect: boolean;
  nextSceneId: number | null;
  endingId: number | null;
}

export interface AdminLine extends Evidence {
  lineId: number;
  speaker: string | null;
  content: string;
}

export interface AdminScene extends Evidence {
  sceneId: number;
  title: string;
  assetId: number;
  sortOrder: number;
  lines: AdminLine[];
  choicePoint: { choicePointId: number; question: string; options: AdminOption[] } | null;
}

export interface AdminEnding extends Evidence {
  endingId: number;
  title: string;
  consequence: string;
  explanation: string;
}

export interface PublishLog {
  action: 'publish' | 'unpublish' | 'submit' | 'reject';
  reason: string | null;
  userName: string | null;
  createdAt: string;
}

export interface AdminChapter extends Evidence {
  chapterId: number;
  title: string;
  description: string;
  era: string;
  sortOrder: number;
  visibility: Visibility;
  status: ChapterStatus;
  intro: string | null;
  summary: string | null;
  startSceneId: number | null;
  scenes: AdminScene[];
  endings: AdminEnding[];
  publishLogs: PublishLog[];
}

export type ContentType = 'chapter' | 'scene' | 'line' | 'option' | 'ending';
export interface ContentRef {
  contentType: ContentType;
  contentId: number;
  label: string;
}

export interface NeedsCheckItem extends ContentRef {
  chapterId: number;
  chapterTitle: string;
}

export interface ChapterIssue extends ContentRef {
  level: 'error' | 'warning';
  code: string;
  message: string;
}

export interface AdminSource extends SourceView {
  usageCount: number;
}

export interface AdminAsset extends AssetRef {
  name: string;
  sizeBytes: number;
}

export interface AdminUser extends SessionUser {
  isLocked: boolean;
  isEmailVerified: boolean;
  createdAt: string;
}

// ---------------------------------------------------------------- extras
/** The first scene of the first open chapter, for guests (US-05). */
export interface Trial {
  chapter: ChapterIntro;
  scene: SceneView;
}
/** Like AnswerResult, but a guest goes no further than one scene. */
export type TrialResult = { correct: true } | { correct: false; ending: EndingView };

export interface EndingCollection {
  chapterId: number;
  title: string;
  /** null = not met yet; nothing about it is sent */
  endings: ({ endingId: number; title: string } | null)[];
}

export interface AdminFeedback {
  feedbackId: number;
  type: FeedbackType;
  message: string;
  status: FeedbackStatus;
  chapterId: number;
  sceneId: number | null;
  endingId: number | null;
  placeLabel: string;
  /** false when the scene or ending was deleted since */
  placeExists: boolean;
  userName: string | null;
  createdAt: string;
}

export interface ChapterStats {
  chapterId: number;
  title: string;
  players: number;
  completed: number;
  choicePoints: {
    choicePointId: number;
    sceneTitle: string;
    question: string;
    answers: number;
    wrong: number;
  }[];
}

export interface UserProgressView {
  user: AdminUser;
  chapters: {
    chapterId: number;
    title: string;
    status: ProgressStatus;
    runNo: number;
    /** null when the saved scene was deleted */
    sceneTitle: string | null;
    atChoicePoint: boolean;
    updatedAt: string;
  }[];
  recentChoices: {
    createdAt: string;
    chapterTitle: string | null;
    question: string | null;
    option: string | null;
    isCorrect: boolean;
  }[];
}

export interface ErrorLogEntry {
  time: string;
  source: 'api' | 'web';
  message: string;
  method?: string;
  path?: string;
  stack?: string;
}
