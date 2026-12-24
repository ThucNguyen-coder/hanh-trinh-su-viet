'use client';

import {
  choicePointSchema,
  dialoguesSchema,
  sceneSchema,
  type AdminOption,
  type AdminScene,
} from '@su-viet/shared';
import { AssetSelect, type EditorContext } from './chapter-editor';
import {
  DeleteButton,
  ErrorNotice,
  EvidenceFields,
  MoveButtons,
  moved,
  SaveBar,
  useDraft,
  type Evidence,
} from './shared';
import { Form, useSubmit } from '@/components/site/form';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { api } from '@/lib/api';

type Props = EditorContext & { scene: AdminScene };

export function SceneEditor(props: Props) {
  return (
    <div className="grid gap-8 border-t border-line pt-4">
      <SceneInfo {...props} />
      <Dialogues {...props} />
      <ChoicePoint {...props} />
    </div>
  );
}

function SceneInfo({ scene, assets, sources, reload }: Props) {
  const draft = useDraft({
    title: scene.title,
    assetId: scene.assetId,
    sourceIds: scene.sourceIds,
    needsCheck: scene.needsCheck,
  });
  const { submit, busy, fields, error } = useSubmit(sceneSchema, async (data) => {
    await api.put(`/admin/scenes/${scene.sceneId}`, data);
    await reload();
    draft.reset();
  });
  const form = draft.value;
  return (
    <Form onSubmit={() => void submit({ ...form, assetId: form.assetId || undefined })}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Tên cảnh" error={fields.title}>
          <Input value={form.title} onChange={(e) => draft.set({ title: e.target.value })} />
        </Field>
        <Field label="Tài nguyên 3D của cảnh" error={fields.assetId}>
          <AssetSelect
            assets={assets}
            value={form.assetId}
            onChange={(assetId) => draft.set({ assetId })}
          />
        </Field>
      </div>
      <EvidenceFields value={form} sources={sources} onChange={draft.set} />
      {!Object.keys(fields).length && <ErrorNotice error={error} />}
      <SaveBar dirty={draft.dirty} busy={busy} label="Lưu cảnh">
        <DeleteButton
          label="Xóa cảnh"
          question={`Cảnh “${scene.title}” sẽ mất cùng lời thoại và điểm chọn của nó.`}
          onDelete={async () => {
            await api.delete(`/admin/scenes/${scene.sceneId}`);
            await reload();
          }}
        />
      </SaveBar>
    </Form>
  );
}

interface LineDraft extends Evidence {
  /** Identifies the row on screen, also before the line has an id. */
  key: string;
  lineId: number | null;
  speaker: string;
  content: string;
}
let nextKey = 0;
const newKey = () => `new-${(nextKey += 1)}`;

function Dialogues({ scene, sources, reload }: Props) {
  const draft = useDraft({
    lines: scene.lines.map((line): LineDraft => ({
      ...line,
      key: `line-${line.lineId}`,
      speaker: line.speaker ?? '',
    })),
  });
  const { submit, busy, fields, error } = useSubmit(dialoguesSchema, async (data) => {
    await api.put(`/admin/scenes/${scene.sceneId}/dialogues`, data);
    await reload();
    draft.reset();
  });
  const { lines } = draft.value;
  const setLine = (index: number, change: Partial<LineDraft>) =>
    draft.set({ lines: lines.map((line, i) => (i === index ? { ...line, ...change } : line)) });
  return (
    <Form onSubmit={() => void submit({ lines: lines.map(({ key: _, ...line }) => line) })}>
      <h4 className="text-lg font-semibold">Lời thoại và chú thích</h4>
      <ol className="grid gap-4">
        {lines.map((line, index) => (
          <li key={line.key} className="grid gap-3 border-l-4 border-line pl-4">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Người nói (để trống nếu là chú thích)" className="min-w-60 flex-1">
                <Input
                  value={line.speaker}
                  onChange={(e) => setLine(index, { speaker: e.target.value })}
                />
              </Field>
              <MoveButtons
                name={`dòng ${index + 1}`}
                index={index}
                count={lines.length}
                onMove={(to) => draft.set({ lines: moved(lines, index, to) })}
              />
              <Button
                variant="outline"
                size="small"
                aria-label={`Xóa dòng ${index + 1}`}
                onClick={() => draft.set({ lines: lines.filter((_, i) => i !== index) })}
              >
                Xóa
              </Button>
            </div>
            <Field label={`Nội dung dòng ${index + 1}`} error={fields[`lines.${index}.content`]}>
              <Textarea
                className="min-h-16"
                value={line.content}
                onChange={(e) => setLine(index, { content: e.target.value })}
              />
            </Field>
            <EvidenceFields
              value={line}
              sources={sources}
              onChange={({ sourceIds, needsCheck }) => setLine(index, { sourceIds, needsCheck })}
            />
          </li>
        ))}
      </ol>
      <Button
        variant="outline"
        className="justify-self-start"
        onClick={() =>
          draft.set({
            lines: [
              ...lines,
              {
                key: newKey(),
                lineId: null,
                speaker: '',
                content: '',
                sourceIds: [],
                // Until somebody attaches a source, the text counts as unverified.
                needsCheck: true,
              },
            ],
          })
        }
      >
        Thêm dòng
      </Button>
      {!Object.keys(fields).length && <ErrorNotice error={error} />}
      <SaveBar dirty={draft.dirty} busy={busy} label="Lưu lời thoại" />
    </Form>
  );
}

interface OptionDraft extends Evidence {
  key: string;
  optionId: number | null;
  content: string;
  isCorrect: boolean;
  /** 'end', 'scene:12', 'ending:7' or '' when not chosen yet */
  target: string;
}

const targetOf = (option: AdminOption) =>
  option.nextSceneId
    ? `scene:${option.nextSceneId}`
    : option.endingId
      ? `ending:${option.endingId}`
      : option.isCorrect
        ? 'end'
        : '';

function toTarget(value: string) {
  const [type, id] = value.split(':');
  if (type === 'end') return { type: 'end' };
  if (type === 'scene') return { type: 'scene', sceneId: Number(id) };
  if (type === 'ending') return { type: 'ending', endingId: Number(id) };
  return undefined;
}

const emptyOption = (): OptionDraft => ({
  key: newKey(),
  optionId: null,
  content: '',
  isCorrect: false,
  target: '',
  sourceIds: [],
  needsCheck: true,
});

function ChoicePoint({ chapter, scene, sources, reload }: Props) {
  const draft = useDraft({
    question: scene.choicePoint?.question ?? '',
    options:
      scene.choicePoint?.options.map((option): OptionDraft => ({
        ...option,
        key: `option-${option.optionId}`,
        target: targetOf(option),
      })) ?? [],
  });
  const { submit, busy, fields, error } = useSubmit(choicePointSchema, async (data) => {
    await api.put(`/admin/scenes/${scene.sceneId}/choice-point`, data);
    await reload();
    draft.reset();
  });
  const { question, options } = draft.value;
  const setOption = (index: number, change: Partial<OptionDraft>) =>
    draft.set({ options: options.map((o, i) => (i === index ? { ...o, ...change } : o)) });
  const send = () =>
    submit({
      question,
      options: options.map(({ key: _, target, ...option }) => ({
        ...option,
        target: toTarget(target),
      })),
    });
  return (
    <Form onSubmit={() => void send()}>
      <h4 className="text-lg font-semibold">Điểm chọn</h4>
      <Field label="Câu hỏi" error={fields.question}>
        <Input value={question} onChange={(e) => draft.set({ question: e.target.value })} />
      </Field>
      <ol className="grid gap-4">
        {options.map((option, index) => {
          const name = `phương án ${index + 1}`;
          return (
            <li key={option.key} className="grid gap-3 border-l-4 border-line pl-4">
              <Field label={`Nội dung ${name}`} error={fields[`options.${index}.content`]}>
                <Input
                  value={option.content}
                  onChange={(e) => setOption(index, { content: e.target.value })}
                />
              </Field>
              <div className="flex flex-wrap items-start gap-4">
                <label className="flex items-center gap-2 md:mt-9">
                  <input
                    type="checkbox"
                    className="size-5 accent-river"
                    checked={option.isCorrect}
                    aria-label={`Đánh dấu ${name} là đúng`}
                    onChange={(e) => setOption(index, { isCorrect: e.target.checked, target: '' })}
                  />
                  Phương án đúng
                </label>
                <Field
                  label={`Nơi ${name} dẫn tới`}
                  error={fields[`options.${index}.target`]}
                  className="min-w-60 flex-1"
                >
                  <Select
                    value={option.target}
                    onChange={(e) => setOption(index, { target: e.target.value })}
                  >
                    <option value="">Chọn nơi dẫn tới</option>
                    {option.isCorrect ? (
                      <>
                        {chapter.scenes
                          .filter((s) => s.sceneId !== scene.sceneId)
                          .map((s) => (
                            <option key={s.sceneId} value={`scene:${s.sceneId}`}>
                              Cảnh: {s.title}
                            </option>
                          ))}
                        <option value="end">Hoàn thành chương</option>
                      </>
                    ) : (
                      chapter.endings.map((e) => (
                        <option key={e.endingId} value={`ending:${e.endingId}`}>
                          Kết cục: {e.title}
                        </option>
                      ))
                    )}
                  </Select>
                </Field>
                <Button
                  variant="outline"
                  size="small"
                  className="md:mt-8"
                  aria-label={`Xóa ${name}`}
                  onClick={() => draft.set({ options: options.filter((_, i) => i !== index) })}
                >
                  Xóa
                </Button>
              </div>
              <EvidenceFields
                value={option}
                sources={sources}
                onChange={({ sourceIds, needsCheck }) =>
                  setOption(index, { sourceIds, needsCheck })
                }
              />
            </li>
          );
        })}
      </ol>
      {fields.options && <p className="font-medium text-danger">{fields.options}</p>}
      <Button
        variant="outline"
        className="justify-self-start"
        onClick={() => draft.set({ options: [...options, emptyOption()] })}
      >
        Thêm phương án
      </Button>
      {!Object.keys(fields).length && <ErrorNotice error={error} />}
      <SaveBar dirty={draft.dirty} busy={busy} label="Lưu điểm chọn">
        {scene.choicePoint && (
          <DeleteButton
            label="Xóa điểm chọn"
            question="Câu hỏi và mọi phương án của cảnh này sẽ mất."
            onDelete={async () => {
              await api.delete(`/admin/scenes/${scene.sceneId}/choice-point`);
              await reload();
              draft.reset();
            }}
          />
        )}
      </SaveBar>
    </Form>
  );
}
