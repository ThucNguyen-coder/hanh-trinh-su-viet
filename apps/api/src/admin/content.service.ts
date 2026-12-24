import { Injectable } from '@nestjs/common';
import type {
  AdminAsset,
  AdminChapter,
  AdminChapterRow,
  AdminSource,
  AssetRef,
  chapterCreateSchema,
  ChapterIssue,
  ChapterStatus,
  chapterUpdateSchema,
  choicePointSchema,
  ContentRef,
  ContentType,
  dialoguesSchema,
  endingSchema,
  NeedsCheckItem,
  sceneSchema,
  sourceSchema,
  Visibility,
} from '@su-viet/shared';
import type { z } from 'zod';
import { AppError } from '../common/app-error.js';
import { ISSUE_MESSAGES } from '../common/messages.js';
import { DatabaseService } from '../database/database.service.js';

interface RefRow {
  ContentType: ContentType;
  ContentId: number;
  Label: string;
}
interface IssueRow extends RefRow {
  Level: 'error' | 'warning';
  Code: string;
}
/** The procedure returns sources as [{ id }]. */
type WithSourceIds<T> = T & { sources?: { id: number }[] };

const toRef = (r: RefRow): ContentRef => ({
  contentType: r.ContentType,
  contentId: r.ContentId,
  label: r.Label,
});
const toIssue = (r: IssueRow): ChapterIssue => ({
  ...toRef(r),
  level: r.Level,
  code: r.Code,
  message: ISSUE_MESSAGES[r.Code] ?? r.Code,
});

/** Replaces every `sources: [{ id }]` in the document with `sourceIds: [id]`. */
function flattenSources(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(flattenSources);
  if (value === null || typeof value !== 'object') return value;
  const { sources, ...rest } = value as WithSourceIds<Record<string, unknown>>;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(rest)) out[key] = flattenSources(child);
  if (sources) out.sourceIds = (sources as { id: number }[]).map((s) => s.id);
  return out;
}

@Injectable()
export class ContentService {
  constructor(private readonly db: DatabaseService) {}

  async listChapters(): Promise<AdminChapterRow[]> {
    const rows = await this.db.call<{
      ChapterId: number;
      Title: string;
      Era: string;
      SortOrder: number;
      Visibility: Visibility;
      Status: ChapterStatus;
      SceneCount: number;
    }>('usp_Content_ListChapters');
    return rows.map((r) => ({
      chapterId: r.ChapterId,
      title: r.Title,
      era: r.Era,
      sortOrder: r.SortOrder,
      visibility: r.Visibility,
      status: r.Status,
      sceneCount: r.SceneCount,
    }));
  }

  async getChapter(chapterId: number): Promise<AdminChapter> {
    const row = await this.db.callOne<{ Json: string }>('usp_Content_GetChapter', {
      ChapterId: chapterId,
    });
    const chapter = flattenSources(JSON.parse(row.Json)) as AdminChapter;
    // SQL Server writes UTC times into JSON without saying that they are UTC.
    for (const log of chapter.publishLogs) log.createdAt += 'Z';
    return chapter;
  }

  async createChapter(input: z.output<typeof chapterCreateSchema>) {
    const row = await this.db.callOne<{ ChapterId: number }>('usp_Content_CreateChapter', {
      Title: input.title,
      Description: input.description,
      Era: input.era,
    });
    return { chapterId: row.ChapterId };
  }

  async updateChapter(chapterId: number, input: z.output<typeof chapterUpdateSchema>) {
    await this.db.call('usp_Content_UpdateChapter', {
      ChapterId: chapterId,
      Title: input.title,
      Description: input.description,
      Era: input.era,
      Intro: input.intro,
      Summary: input.summary,
      NeedsCheck: input.needsCheck,
      SourceIds: JSON.stringify(input.sourceIds),
    });
  }

  async setChapterOrder(ids: number[]) {
    await this.db.call('usp_Content_SetChapterOrder', { ChapterIds: JSON.stringify(ids) });
  }

  async setVisibility(chapterId: number, visibility: Visibility) {
    await this.db.call('usp_Content_SetVisibility', {
      ChapterId: chapterId,
      Visibility: visibility,
    });
  }

  async setStartScene(chapterId: number, sceneId: number) {
    await this.db.call('usp_Content_SetStartScene', { ChapterId: chapterId, SceneId: sceneId });
  }

  async setSceneOrder(chapterId: number, ids: number[]) {
    await this.db.call('usp_Content_SetSceneOrder', {
      ChapterId: chapterId,
      SceneIds: JSON.stringify(ids),
    });
  }

  async saveScene(
    target: { chapterId: number } | { sceneId: number },
    input: z.output<typeof sceneSchema>,
  ) {
    const row = await this.db.callOne<{ SceneId: number }>('usp_Content_SaveScene', {
      SceneId: 'sceneId' in target ? target.sceneId : null,
      ChapterId: 'chapterId' in target ? target.chapterId : null,
      Title: input.title,
      AssetId: input.assetId,
      NeedsCheck: input.needsCheck,
      SourceIds: JSON.stringify(input.sourceIds),
    });
    return { sceneId: row.SceneId };
  }

  async deleteScene(sceneId: number) {
    const usage = await this.db.call<RefRow>('usp_Content_DeleteScene', { SceneId: sceneId });
    if (usage.length) throw new AppError(409, 'SCENE_IN_USE', { details: usage.map(toRef) });
  }

  async saveDialogues(sceneId: number, input: z.output<typeof dialoguesSchema>) {
    await this.db.call('usp_Content_SaveDialogues', {
      SceneId: sceneId,
      Lines: JSON.stringify(input.lines),
    });
  }

  async saveChoicePoint(sceneId: number, input: z.output<typeof choicePointSchema>) {
    const options = input.options.map(({ target, ...option }) => ({
      ...option,
      nextSceneId: target.type === 'scene' ? target.sceneId : null,
      endingId: target.type === 'ending' ? target.endingId : null,
    }));
    const row = await this.db.callOne<{ ChoicePointId: number }>('usp_Content_SaveChoicePoint', {
      SceneId: sceneId,
      Question: input.question,
      Options: JSON.stringify(options),
    });
    return { choicePointId: row.ChoicePointId };
  }

  async saveEnding(
    target: { chapterId: number } | { endingId: number },
    input: z.output<typeof endingSchema>,
  ) {
    const row = await this.db.callOne<{ EndingId: number }>('usp_Content_SaveEnding', {
      EndingId: 'endingId' in target ? target.endingId : null,
      ChapterId: 'chapterId' in target ? target.chapterId : null,
      Title: input.title,
      Consequence: input.consequence,
      Explanation: input.explanation,
      NeedsCheck: input.needsCheck,
      SourceIds: JSON.stringify(input.sourceIds),
    });
    return { endingId: row.EndingId };
  }

  async listSources(): Promise<AdminSource[]> {
    const rows = await this.db.call<{
      SourceId: number;
      Title: string;
      Author: string | null;
      Year: string | null;
      PageOrUrl: string;
      UsageCount: number;
    }>('usp_Content_ListSources');
    return rows.map((r) => ({
      sourceId: r.SourceId,
      title: r.Title,
      author: r.Author,
      year: r.Year,
      pageOrUrl: r.PageOrUrl,
      usageCount: r.UsageCount,
    }));
  }

  async saveSource(sourceId: number | null, input: z.output<typeof sourceSchema>) {
    const row = await this.db.callOne<{ SourceId: number }>('usp_Content_SaveSource', {
      SourceId: sourceId,
      Title: input.title,
      Author: input.author,
      Year: input.year,
      PageOrUrl: input.pageOrUrl,
    });
    return { sourceId: row.SourceId };
  }

  async deleteSource(sourceId: number) {
    const usage = await this.db.call<RefRow>('usp_Content_DeleteSource', { SourceId: sourceId });
    if (usage.length) throw new AppError(409, 'SOURCE_IN_USE', { details: usage.map(toRef) });
  }

  async listNeedsCheck(chapterId: number | null): Promise<NeedsCheckItem[]> {
    const rows = await this.db.call<RefRow & { ChapterId: number; ChapterTitle: string }>(
      'usp_Content_ListNeedsCheck',
      { ChapterId: chapterId },
    );
    return rows.map((r) => ({
      ...toRef(r),
      chapterId: r.ChapterId,
      chapterTitle: r.ChapterTitle,
    }));
  }

  async listAssets(): Promise<AdminAsset[]> {
    const rows = await this.db.call<{
      AssetId: number;
      Name: string;
      Type: AssetRef['type'];
      SizeBytes: number;
      Path: string;
    }>('usp_Content_ListAssets');
    return rows.map((r) => ({
      assetId: r.AssetId,
      name: r.Name,
      type: r.Type,
      sizeBytes: r.SizeBytes,
      path: r.Path,
    }));
  }

  async registerAsset(asset: Omit<AdminAsset, 'assetId'>) {
    const row = await this.db.callOne<{ AssetId: number }>('usp_Content_RegisterAsset', {
      Name: asset.name,
      Type: asset.type,
      SizeBytes: asset.sizeBytes,
      Path: asset.path,
    });
    return { assetId: row.AssetId };
  }

  async checkChapter(chapterId: number): Promise<{ issues: ChapterIssue[] }> {
    const rows = await this.db.call<IssueRow>('usp_Content_CheckChapter', { ChapterId: chapterId });
    return { issues: rows.map(toIssue) };
  }

  async publish(chapterId: number, userId: number) {
    const rows = await this.db.call<IssueRow>('usp_Content_Publish', {
      ChapterId: chapterId,
      UserId: userId,
    });
    if (rows.length) throw new AppError(409, 'CHAPTER_NOT_READY', { details: rows.map(toIssue) });
  }

  async unpublish(chapterId: number, userId: number) {
    await this.db.call('usp_Content_Unpublish', { ChapterId: chapterId, UserId: userId });
  }

  async submit(chapterId: number, userId: number) {
    await this.db.call('usp_Content_Submit', { ChapterId: chapterId, UserId: userId });
  }

  async reject(chapterId: number, userId: number, reason: string) {
    await this.db.call('usp_Content_Reject', {
      ChapterId: chapterId,
      UserId: userId,
      Reason: reason,
    });
  }

  async deleteChapter(chapterId: number) {
    await this.db.call('usp_Content_DeleteChapter', { ChapterId: chapterId });
  }

  async deleteEnding(endingId: number) {
    const usage = await this.db.call<RefRow>('usp_Content_DeleteEnding', { EndingId: endingId });
    if (usage.length) throw new AppError(409, 'ENDING_IN_USE', { details: usage.map(toRef) });
  }

  async deleteChoicePoint(sceneId: number) {
    await this.db.call('usp_Content_DeleteChoicePoint', { SceneId: sceneId });
  }

  async renameAsset(assetId: number, name: string) {
    await this.db.call('usp_Content_RenameAsset', { AssetId: assetId, Name: name });
  }

  /** Returns the path of the file that nothing uses any more. */
  async deleteAsset(assetId: number): Promise<string> {
    const [usage, deleted] = (await this.db.callMany('usp_Content_DeleteAsset', {
      AssetId: assetId,
    })) as [RefRow[], { Path: string }[]];
    if (usage.length) throw new AppError(409, 'ASSET_IN_USE', { details: usage.map(toRef) });
    return deleted[0]!.Path;
  }
}
