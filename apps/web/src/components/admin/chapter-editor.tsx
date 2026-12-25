'use client';

import {
  chapterUpdateSchema,
  rejectSchema,
  sceneSchema,
  type AdminAsset,
  type AdminChapter,
  type AdminSource,
  type ChapterIssue,
  type ContentRef,
} from '@su-viet/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { EndingEditor } from './ending-editor';
import { SceneEditor } from './scene-editor';
import {
  CONTENT_LABEL,
  DeleteButton,
  ErrorNotice,
  EvidenceFields,
  formatDate,
  LoadFailed,
  MoveButtons,
  moved,
  SaveBar,
  STATUS_LABEL,
  useAction,
  useDraft,
  VISIBILITY_LABEL,
} from './shared';
import { Form, useSubmit } from '@/components/site/form';
import { useSession } from '@/components/site/session';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api, toApiError, type ApiError } from '@/lib/api';

/** Everything the editors of one chapter share. */
export interface EditorContext {
  chapter: AdminChapter;
  sources: AdminSource[];
  assets: AdminAsset[];
  /** Published chapters can only be looked at. */
  readOnly: boolean;
  reload: () => Promise<void>;
}

export function ChapterEditor({ chapterId }: { chapterId: number }) {
  const [data, setData] = useState<Omit<EditorContext, 'readOnly' | 'reload'>>();
  const [error, setError] = useState<ApiError>();
  const reload = useCallback(async () => {
    try {
      const [chapter, sources, assets] = await Promise.all([
        api.get<AdminChapter>(`/admin/chapters/${chapterId}`),
        api.get<AdminSource[]>('/admin/sources'),
        api.get<AdminAsset[]>('/admin/assets'),
      ]);
      setData({ chapter, sources, assets });
      setError(undefined);
    } catch (reason) {
      setError(toApiError(reason));
    }
  }, [chapterId]);
  useEffect(() => void reload(), [reload]);

  if (error) return <LoadFailed error={error} onRetry={() => void reload()} />;
  if (!data) return <p>Đang tải chương…</p>;
  const context = { ...data, readOnly: data.chapter.status !== 'draft', reload };
  return <Editor {...context} />;
}

function Editor(context: EditorContext) {
  const { chapter, readOnly } = context;
  /** The scene or ending whose editor is open, e.g. "scene-12". */
  // A feedback item links straight to its scene or ending, e.g. "#scene-12" (US-53).
  const [open, setOpen] = useState<string | undefined>(() => location.hash.slice(1) || undefined);
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);
  const goTo = (ref: ContentRef) => {
    const scene = chapter.scenes.find(
      (s) =>
        (ref.contentType === 'scene' && s.sceneId === ref.contentId) ||
        (ref.contentType === 'line' && s.lines.some((l) => l.lineId === ref.contentId)) ||
        (ref.contentType === 'option' &&
          s.choicePoint?.options.some((o) => o.optionId === ref.contentId)),
    );
    const key = scene
      ? `scene-${scene.sceneId}`
      : ref.contentType === 'ending'
        ? `ending-${ref.contentId}`
        : 'chapter-info';
    setOpen(key);
    requestAnimationFrame(() => document.getElementById(key)?.scrollIntoView());
  };

  return (
    <>
      <div className="grid gap-2">
        <Link href="/quan-tri/chuong" className="justify-self-start underline">
          Về danh sách chương
        </Link>
        <h1 className="text-3xl font-bold">{chapter.title}</h1>
        <p>
          Trạng thái: <strong>{STATUS_LABEL[chapter.status]}</strong>. Người chơi thấy:{' '}
          <strong>{VISIBILITY_LABEL[chapter.visibility]}</strong>.
        </p>
      </div>
      <PublishPanel {...context} onGoTo={goTo} />
      {readOnly && (
        <Notice>
          {chapter.status === 'published'
            ? 'Chương đang xuất bản nên chỉ xem được. Quản trị viên gỡ xuất bản thì mới sửa được.'
            : 'Chương đang chờ duyệt nên chỉ xem được.'}
        </Notice>
      )}
      <ChapterInfo {...context} />
      <Scenes {...context} open={open} setOpen={setOpen} />
      <Endings {...context} open={open} setOpen={setOpen} />
    </>
  );
}

function PublishPanel(props: EditorContext & { onGoTo: (ref: ContentRef) => void }) {
  const { chapter, reload, onGoTo } = props;
  const [issues, setIssues] = useState<ChapterIssue[]>();
  const [confirming, setConfirming] = useState(false);
  const isAdmin = useSession().user?.role === 'admin';
  const router = useRouter();
  const { run, busy, error } = useAction();
  const url = `/admin/chapters/${chapter.chapterId}`;

  const check = () =>
    run(async () => setIssues((await api.get<{ issues: ChapterIssue[] }>(`${url}/check`)).issues));
  const publish = () =>
    run(async () => {
      try {
        await api.post(`${url}/publish`);
        setIssues(undefined);
        await reload();
      } catch (reason) {
        const failure = toApiError(reason);
        if (failure.code !== 'CHAPTER_NOT_READY') throw failure;
        setIssues(failure.body.details as ChapterIssue[]);
      }
    });
  const unpublish = async () => {
    setConfirming(false);
    await run(async () => {
      await api.post(`${url}/unpublish`);
      await reload();
    });
  };
  const submitForReview = () =>
    run(async () => {
      await api.post(`${url}/submit`);
      await reload();
    });
  const { status } = chapter;
  const lastRejection = chapter.publishLogs[0]?.action === 'reject' && chapter.publishLogs[0];
  const errors = issues?.filter((i) => i.level === 'error') ?? [];

  return (
    <section aria-label="Xuất bản" className="grid gap-4 rounded-lg bg-paper p-5">
      <div className="flex flex-wrap gap-3">
        {isAdmin && status !== 'published' && (
          <Button variant="primary" disabled={busy} onClick={() => void publish()}>
            {status === 'pending' ? 'Duyệt và xuất bản' : 'Xuất bản'}
          </Button>
        )}
        {isAdmin && status === 'pending' && <RejectButton url={url} reload={reload} />}
        {isAdmin && status === 'published' && (
          <Button variant="danger" disabled={busy} onClick={() => setConfirming(true)}>
            Gỡ xuất bản
          </Button>
        )}
        {!isAdmin && status === 'draft' && (
          <Button variant="primary" disabled={busy} onClick={() => void submitForReview()}>
            Gửi duyệt
          </Button>
        )}
        <Button variant="outline" disabled={busy} onClick={() => void check()}>
          Kiểm tra
        </Button>
        {status !== 'published' && (
          <Button asChild variant="outline">
            <Link href={`/xem-truoc/${chapter.chapterId}`}>Xem trước</Link>
          </Button>
        )}
        <DeleteButton
          label="Xóa chương"
          question={`Chương “${chapter.title}” sẽ mất cùng mọi cảnh, điểm chọn, kết cục và tiến trình của người chơi trong chương này.`}
          onDelete={async () => {
            await api.delete(url);
            router.push('/quan-tri/chuong');
          }}
        />
      </div>
      {status === 'draft' && lastRejection && (
        <Notice kind="error">
          <p className="font-semibold">Chương bị trả lại</p>
          <p>Lý do: {lastRejection.reason}</p>
        </Notice>
      )}
      <ErrorNotice error={error} />
      {issues && issues.length === 0 && (
        <Notice kind="success">Chương hợp lệ, xuất bản được.</Notice>
      )}
      {issues && issues.length > 0 && (
        <Notice kind={errors.length ? 'error' : 'info'}>
          <p className="font-semibold">
            {errors.length
              ? `Chưa xuất bản được, còn ${errors.length} lỗi:`
              : 'Xuất bản được, nhưng nên xem lại:'}
          </p>
          <ul className="mt-1 list-disc pl-5">
            {issues.map((issue, index) => (
              <li key={index}>
                {issue.message}{' '}
                <button type="button" className="underline" onClick={() => onGoTo(issue)}>
                  {CONTENT_LABEL[issue.contentType]}: {issue.label}
                </button>
              </li>
            ))}
          </ul>
        </Notice>
      )}
      {chapter.publishLogs.length > 0 && (
        <details>
          <summary className="font-medium">Lịch sử xuất bản</summary>
          <ul className="mt-2 grid gap-1">
            {chapter.publishLogs.map((log, index) => (
              <li key={index}>
                {formatDate(log.createdAt)}: {LOG_LABEL[log.action]} bởi{' '}
                {log.userName ?? 'tài khoản đã xóa'}
                {log.reason && `. Lý do: ${log.reason}`}
              </li>
            ))}
          </ul>
        </details>
      )}
      <Dialog
        open={confirming}
        title="Gỡ xuất bản chương này?"
        description="Người chơi sẽ không thấy chương nữa. Tiến trình của người đang chơi được giữ nguyên."
        onClose={() => setConfirming(false)}
      >
        <DialogActions>
          <Button variant="outline" onClick={() => setConfirming(false)}>
            Hủy
          </Button>
          <Button variant="danger" onClick={() => void unpublish()}>
            Gỡ xuất bản
          </Button>
        </DialogActions>
      </Dialog>
    </section>
  );
}

function RejectButton({ url, reload }: { url: string; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const { submit, busy, fields, error } = useSubmit(rejectSchema, async (data) => {
    await api.post(`${url}/reject`, data);
    setOpen(false);
    await reload();
  });
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Trả lại
      </Button>
      <Dialog
        open={open}
        title="Trả lại chương này?"
        description="Chương trở về bản nháp để biên tập viên sửa."
        onClose={() => setOpen(false)}
      >
        <Form onSubmit={() => void submit({ reason })}>
          {!Object.keys(fields).length && <ErrorNotice error={error} />}
          <Field label="Lý do trả lại" error={fields.reason}>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <DialogActions>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={busy}>
              Trả lại
            </Button>
          </DialogActions>
        </Form>
      </Dialog>
    </>
  );
}

const LOG_LABEL = {
  publish: 'xuất bản',
  unpublish: 'gỡ xuất bản',
  submit: 'gửi duyệt',
  reject: 'trả lại',
} as const;

function ChapterInfo({ chapter, sources, readOnly, reload }: EditorContext) {
  const draft = useDraft({
    title: chapter.title,
    era: chapter.era,
    description: chapter.description,
    intro: chapter.intro ?? '',
    summary: chapter.summary ?? '',
    sourceIds: chapter.sourceIds,
    needsCheck: chapter.needsCheck,
  });
  const { submit, busy, fields, error } = useSubmit(chapterUpdateSchema, async (data) => {
    await api.put(`/admin/chapters/${chapter.chapterId}`, data);
    await reload();
    draft.reset();
  });
  const form = draft.value;
  return (
    <section id="chapter-info" className="grid gap-4 rounded-lg bg-paper p-5">
      <h2 className="text-2xl font-bold">Thông tin chương</h2>
      <Editable readOnly={readOnly}>
        <Form onSubmit={() => void submit(form)}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Tên chương" error={fields.title}>
              <Input value={form.title} onChange={(e) => draft.set({ title: e.target.value })} />
            </Field>
            <Field label="Thời kỳ" error={fields.era}>
              <Input value={form.era} onChange={(e) => draft.set({ era: e.target.value })} />
            </Field>
          </div>
          <Field label="Mô tả" error={fields.description}>
            <Textarea
              value={form.description}
              onChange={(e) => draft.set({ description: e.target.value })}
            />
          </Field>
          <Field
            label="Giới thiệu bối cảnh"
            error={fields.intro}
            hint="Không bắt buộc. Hiện trước cảnh đầu tiên. Cách một dòng trống để sang đoạn mới."
          >
            <Textarea
              rows={5}
              value={form.intro}
              onChange={(e) => draft.set({ intro: e.target.value })}
            />
          </Field>
          <Field
            label="Tóm tắt diễn biến thật"
            error={fields.summary}
            hint="Bắt buộc khi xuất bản. Hiện ở màn tổng kết."
          >
            <Textarea
              rows={6}
              value={form.summary}
              onChange={(e) => draft.set({ summary: e.target.value })}
            />
          </Field>
          <EvidenceFields value={form} sources={sources} onChange={draft.set} />
          {!Object.keys(fields).length && <ErrorNotice error={error} />}
          <SaveBar dirty={draft.dirty} busy={busy} label="Lưu chương" />
        </Form>
      </Editable>
    </section>
  );
}

interface OpenState {
  open: string | undefined;
  setOpen: (key: string | undefined) => void;
}

function Scenes(props: EditorContext & OpenState) {
  const { chapter, assets, readOnly, reload, open, setOpen } = props;
  const { run, busy, error } = useAction();
  const url = `/admin/chapters/${chapter.chapterId}`;
  const act = (action: () => Promise<unknown>) =>
    run(async () => {
      await action();
      await reload();
    });
  return (
    <section className="grid gap-4">
      <h2 className="text-2xl font-bold">Cảnh</h2>
      {chapter.scenes.length > 0 && (
        <Field label="Cảnh bắt đầu" className="max-w-md">
          <Select
            value={chapter.startSceneId ?? ''}
            disabled={busy || readOnly}
            onChange={(e) =>
              void act(() => api.put(`${url}/start-scene`, { sceneId: Number(e.target.value) }))
            }
          >
            {chapter.startSceneId === null && <option value="">Chưa chọn</option>}
            {chapter.scenes.map((scene) => (
              <option key={scene.sceneId} value={scene.sceneId}>
                {scene.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <ErrorNotice error={error} />
      <ol className="grid gap-3">
        {chapter.scenes.map((scene, index) => (
          <li key={scene.sceneId} id={`scene-${scene.sceneId}`} className="rounded-lg bg-paper p-4">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="mr-auto text-lg font-semibold">
                {index + 1}. {scene.title}
              </h3>
              <MoveButtons
                name={scene.title}
                index={index}
                count={chapter.scenes.length}
                disabled={busy || readOnly}
                onMove={(to) =>
                  void act(() =>
                    api.put(`${url}/scenes/order`, {
                      ids: moved(chapter.scenes, index, to).map((s) => s.sceneId),
                    }),
                  )
                }
              />
              <OpenButton name={scene.title} id={`scene-${scene.sceneId}`} {...{ open, setOpen }} />
            </div>
            {/* Hidden, not removed: unsaved edits survive closing the panel. */}
            <div hidden={open !== `scene-${scene.sceneId}`} className="mt-4">
              <Editable readOnly={readOnly}>
                <SceneEditor {...props} scene={scene} />
              </Editable>
            </div>
          </li>
        ))}
      </ol>
      {!readOnly && (
        <NewScene chapterId={chapter.chapterId} assets={assets} reload={reload} setOpen={setOpen} />
      )}
    </section>
  );
}

function OpenButton(props: OpenState & { id: string; name: string }) {
  const isOpen = props.open === props.id;
  return (
    <Button
      variant="outline"
      size="small"
      aria-expanded={isOpen}
      aria-label={`${isOpen ? 'Đóng' : 'Mở'} ${props.name}`}
      onClick={() => props.setOpen(isOpen ? undefined : props.id)}
    >
      {isOpen ? 'Đóng' : 'Mở'}
    </Button>
  );
}

/** Turns off every control inside it while the chapter can only be read. */
export function Editable(props: { readOnly: boolean; children: ReactNode }) {
  return (
    <fieldset disabled={props.readOnly} className="contents">
      {props.children}
    </fieldset>
  );
}

function NewScene(props: {
  chapterId: number;
  assets: AdminAsset[];
  reload: () => Promise<void>;
  setOpen: (key: string) => void;
}) {
  const [form, setForm] = useState({ title: '', assetId: 0 });
  const { submit, busy, fields, error } = useSubmit(sceneSchema, async (data) => {
    const { sceneId } = await api.post<{ sceneId: number }>(
      `/admin/chapters/${props.chapterId}/scenes`,
      data,
    );
    await props.reload();
    setForm({ title: '', assetId: 0 });
    props.setOpen(`scene-${sceneId}`);
  });
  return (
    <Form
      className="grid items-start gap-4 rounded-lg border-2 border-dashed border-silt p-4 md:grid-cols-[1fr_1fr_auto]"
      onSubmit={() => void submit({ ...form, assetId: form.assetId || undefined })}
    >
      <Field label="Tên cảnh mới" error={fields.title}>
        <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      </Field>
      <Field label="Tài nguyên 3D" error={fields.assetId}>
        <AssetSelect
          assets={props.assets}
          value={form.assetId}
          onChange={(assetId) => setForm({ ...form, assetId })}
        />
      </Field>
      <Button type="submit" disabled={busy} className="md:mt-7">
        Thêm cảnh
      </Button>
      {!Object.keys(fields).length && <ErrorNotice error={error} />}
    </Form>
  );
}

export function AssetSelect(props: {
  assets: AdminAsset[];
  value: number;
  onChange: (assetId: number) => void;
}) {
  const { assets, value, onChange, ...rest } = props; // rest: id and aria-* from Field
  return (
    <Select {...rest} value={value} onChange={(e) => onChange(Number(e.target.value))}>
      <option value={0}>Chọn tài nguyên</option>
      {assets.map((asset) => (
        <option key={asset.assetId} value={asset.assetId}>
          {asset.name}
        </option>
      ))}
    </Select>
  );
}

function Endings(props: EditorContext & OpenState) {
  const { chapter, readOnly, open, setOpen } = props;
  return (
    <section className="grid gap-4">
      <h2 className="text-2xl font-bold">Kết cục sai</h2>
      <ul className="grid gap-3">
        {chapter.endings.map((ending) => (
          <li
            key={ending.endingId}
            id={`ending-${ending.endingId}`}
            className="rounded-lg bg-paper p-4"
          >
            <div className="flex items-center gap-3">
              <h3 className="mr-auto text-lg font-semibold">{ending.title}</h3>
              <OpenButton
                name={ending.title}
                id={`ending-${ending.endingId}`}
                {...{ open, setOpen }}
              />
            </div>
            <div hidden={open !== `ending-${ending.endingId}`} className="mt-4">
              <Editable readOnly={readOnly}>
                <EndingEditor {...props} ending={ending} />
              </Editable>
            </div>
          </li>
        ))}
      </ul>
      {!readOnly && (
        <details className="rounded-lg border-2 border-dashed border-silt p-4">
          <summary className="font-semibold">Thêm kết cục</summary>
          <div className="mt-4">
            <EndingEditor {...props} />
          </div>
        </details>
      )}
    </section>
  );
}
