'use client';

import { assetNameSchema, GAME_CONFIG, type AdminAsset } from '@su-viet/shared';
import { useRef, useState } from 'react';
import { DeleteButton, ErrorNotice, LoadFailed } from './shared';
import { Form, useSubmit } from '@/components/site/form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api } from '@/lib/api';
import { useLoad } from '@/lib/use-load';

const TYPE_LABEL = { 'scene-json': 'Cảnh dựng bằng khối', glb: 'Mô hình .glb' } as const;
const MAX_MB = GAME_CONFIG.maxAssetBytes / 1024 / 1024;

export function formatSize(bytes: number): string {
  const number = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  return bytes < 1024 * 1024 ? `${number(bytes / 1024)} KB` : `${number(bytes / 1024 / 1024)} MB`;
}

export function AssetManager() {
  const { data, error, reload } = useLoad(() => api.get<AdminAsset[]>('/admin/assets'), []);
  const [renaming, setRenaming] = useState<AdminAsset>();
  return (
    <>
      <h1 className="text-3xl font-bold">Tài nguyên 3D</h1>
      <Upload onDone={reload} />
      {error && <LoadFailed error={error} onRetry={reload} />}
      {data?.length === 0 && <p>Chưa có tài nguyên nào. Tải lên tệp đầu tiên ở trên.</p>}
      {data && data.length > 0 && (
        <div className="overflow-x-auto rounded-lg bg-paper">
          <table className="w-full min-w-xl text-left">
            <thead>
              <tr className="border-b-2 border-line [&>th]:px-4 [&>th]:py-3">
                <th scope="col">Tên</th>
                <th scope="col">Loại</th>
                <th scope="col">Dung lượng</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {data.map((asset) => (
                <tr
                  key={asset.assetId}
                  className="border-b border-line last:border-0 [&>td]:px-4 [&>td]:py-3"
                >
                  <td className="font-semibold">{asset.name}</td>
                  <td>{TYPE_LABEL[asset.type]}</td>
                  <td>{formatSize(asset.sizeBytes)}</td>
                  <td className="space-x-2">
                    <Button
                      variant="outline"
                      size="small"
                      aria-label={`Đổi tên ${asset.name}`}
                      onClick={() => setRenaming(asset)}
                    >
                      Đổi tên
                    </Button>
                    <DeleteButton
                      label="Xóa tài nguyên"
                      ariaLabel={`Xóa ${asset.name}`}
                      question={`Tệp “${asset.name}” sẽ mất.`}
                      onDelete={async () => {
                        await api.delete(`/admin/assets/${asset.assetId}`);
                        reload();
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {renaming && (
        <Rename
          key={renaming.assetId}
          asset={renaming}
          onClose={() => setRenaming(undefined)}
          onDone={reload}
        />
      )}
    </>
  );
}

function Upload({ onDone }: { onDone: () => void }) {
  const [file, setFile] = useState<File>();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string>();
  const [done, setDone] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const { submit, busy, fields, error } = useSubmit(assetNameSchema, async (data) => {
    await api.post(`/admin/assets?name=${encodeURIComponent(data.name)}`, file);
    setDone(data.name);
    setName('');
    setFile(undefined);
    if (input.current) input.current.value = '';
    onDone();
  });
  const pick = (picked: File | undefined) => {
    setDone(undefined);
    setProblem(undefined);
    setFile(picked);
    if (picked) setName(picked.name.replace(/\.[^.]*$/, ''));
  };
  const send = () => {
    setDone(undefined);
    if (!file) return setProblem('Cần chọn tệp');
    if (!/\.(glb|json)$/i.test(file.name)) return setProblem('Chỉ nhận tệp .glb hoặc .json');
    if (file.size > GAME_CONFIG.maxAssetBytes) {
      return setProblem(`Tệp nặng ${formatSize(file.size)}, vượt mức ${MAX_MB} MB`);
    }
    setProblem(undefined);
    void submit({ name });
  };
  return (
    <Form className="grid gap-4 rounded-lg bg-paper p-5" onSubmit={send}>
      <h2 className="text-xl font-bold">Tải tệp lên</h2>
      {done && <Notice kind="success">Đã tải lên “{done}”. Giờ gắn được vào cảnh.</Notice>}
      {!Object.keys(fields).length && <ErrorNotice error={error} />}
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Field
          label="Tệp 3D"
          error={problem}
          hint={`Mô hình .glb hoặc tệp cảnh .json của game, tối đa ${MAX_MB} MB.`}
        >
          <Input
            ref={input}
            type="file"
            accept=".glb,.json"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </Field>
        <Field label="Tên tài nguyên" error={fields.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
      </div>
      <Button type="submit" className="justify-self-start" disabled={busy}>
        {busy ? 'Đang tải lên…' : 'Tải lên'}
      </Button>
    </Form>
  );
}

function Rename(props: { asset: AdminAsset; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(props.asset.name);
  const { submit, busy, fields, error } = useSubmit(assetNameSchema, async (data) => {
    await api.patch(`/admin/assets/${props.asset.assetId}`, data);
    props.onDone();
    props.onClose();
  });
  return (
    <Dialog open title="Đổi tên tài nguyên" onClose={props.onClose}>
      <Form onSubmit={() => void submit({ name })}>
        {!Object.keys(fields).length && <ErrorNotice error={error} />}
        <Field label="Tên mới" error={fields.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <DialogActions>
          <Button variant="outline" onClick={props.onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={busy}>
            Lưu tên
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  );
}
