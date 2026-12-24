import { Injectable } from '@nestjs/common';
import type {
  AnswerResult,
  ChapterIntro,
  ChapterListItem,
  ChapterProgress,
  ChapterSummary,
  EndingView,
  PlayState,
  ProgressStatus,
  SceneView,
  Visibility,
} from '@su-viet/shared';
import { DatabaseService } from '../database/database.service.js';

interface StateRow {
  ChapterId: number;
  ChoicePointId: number | null;
  Status: ProgressStatus;
  ContentUpdated?: boolean;
  SceneJson: string | null;
}

@Injectable()
export class PlayService {
  constructor(private readonly db: DatabaseService) {}

  async listChapters(): Promise<ChapterListItem[]> {
    const rows = await this.db.call<{
      ChapterId: number;
      Title: string;
      Era: string;
      Visibility: Exclude<Visibility, 'hidden'>;
      Description: string | null;
    }>('usp_Play_ListChapters');
    return rows.map((r) => ({
      chapterId: r.ChapterId,
      title: r.Title,
      era: r.Era,
      visibility: r.Visibility,
      description: r.Description,
    }));
  }

  async listProgress(userId: number): Promise<ChapterProgress[]> {
    const rows = await this.db.call<{ ChapterId: number; Status: ProgressStatus }>(
      'usp_Play_ListProgress',
      { UserId: userId },
    );
    return rows.map((r) => ({ chapterId: r.ChapterId, status: r.Status }));
  }

  async getChapter(chapterId: number): Promise<ChapterIntro> {
    const row = await this.db.callOne<{
      ChapterId: number;
      Title: string;
      Description: string;
      Era: string;
      Intro: string | null;
      SourcesJson: string;
      PreloadJson: string;
    }>('usp_Play_GetChapter', { ChapterId: chapterId });
    return {
      chapterId: row.ChapterId,
      title: row.Title,
      description: row.Description,
      era: row.Era,
      intro: row.Intro,
      sources: JSON.parse(row.SourcesJson),
      preload: JSON.parse(row.PreloadJson),
    };
  }

  start = (userId: number, chapterId: number) => this.state('usp_Play_Start', userId, chapterId);
  continue = (userId: number, chapterId: number) =>
    this.state('usp_Play_Continue', userId, chapterId);
  restart = (userId: number, chapterId: number) =>
    this.state('usp_Play_Restart', userId, chapterId);

  private async state(procedure: string, userId: number, chapterId: number): Promise<PlayState> {
    const row = await this.db.callOne<StateRow>(procedure, {
      UserId: userId,
      ChapterId: chapterId,
    });
    const playing = row.Status === 'playing' && row.SceneJson;
    return {
      chapterId: row.ChapterId,
      status: row.Status,
      atChoicePoint: row.ChoicePointId !== null,
      contentUpdated: row.ContentUpdated ?? false,
      scene: playing ? (JSON.parse(playing) as SceneView) : null,
    };
  }

  async getScene(userId: number, sceneId: number): Promise<SceneView> {
    const row = await this.db.callOne<{ Json: string }>('usp_Play_GetScene', {
      UserId: userId,
      SceneId: sceneId,
    });
    return JSON.parse(row.Json) as SceneView;
  }

  async reach(userId: number, choicePointId: number): Promise<void> {
    await this.db.call('usp_Play_ReachChoicePoint', {
      UserId: userId,
      ChoicePointId: choicePointId,
    });
  }

  async answer(
    userId: number,
    choicePointId: number,
    optionId: number,
    requestKey: string,
  ): Promise<AnswerResult> {
    const row = await this.db.callOne<{
      IsCorrect: boolean;
      NextSceneId: number | null;
      EndingJson: string | null;
    }>('usp_Play_Answer', {
      UserId: userId,
      ChoicePointId: choicePointId,
      OptionId: optionId,
      RequestKey: requestKey,
    });
    if (!row.IsCorrect) {
      return { correct: false, ending: JSON.parse(row.EndingJson ?? 'null') as EndingView };
    }
    return row.NextSceneId === null
      ? { correct: true, completed: true }
      : { correct: true, completed: false, nextSceneId: row.NextSceneId };
  }

  async retry(userId: number, choicePointId: number, requestKey: string): Promise<void> {
    await this.db.call('usp_Play_Retry', {
      UserId: userId,
      ChoicePointId: choicePointId,
      RequestKey: requestKey,
    });
  }

  async summary(userId: number, chapterId: number): Promise<ChapterSummary> {
    const [chapters, endings] = (await this.db.callMany('usp_Play_GetSummary', {
      UserId: userId,
      ChapterId: chapterId,
    })) as [
      {
        Title: string;
        Summary: string;
        SourcesJson: string;
        WrongCount: number;
        RetryCount: number;
      }[],
      { EndingId: number; Title: string; Times: number }[],
    ];
    const chapter = chapters[0]!;
    return {
      title: chapter.Title,
      summary: chapter.Summary,
      sources: JSON.parse(chapter.SourcesJson),
      wrongCount: chapter.WrongCount,
      retryCount: chapter.RetryCount,
      endings: endings.map((e) => ({ endingId: e.EndingId, title: e.Title, times: e.Times })),
    };
  }
}
