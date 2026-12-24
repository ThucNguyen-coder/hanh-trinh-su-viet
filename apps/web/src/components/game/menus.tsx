'use client';

import { useContext } from 'react';
import type { Quality, Settings } from './memory';
import { ExitLabelContext } from './screens';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';

const CONTROLS: [keys: string, action: string][] = [
  ['W A S D hoặc phím mũi tên', 'Đi lại'],
  ['Kéo chuột', 'Xoay góc nhìn'],
  ['Lăn chuột', 'Lại gần hoặc ra xa'],
  ['E', 'Quan sát người hoặc vật ở gần'],
  ['Dấu cách hoặc Enter', 'Sang câu thoại kế tiếp'],
  ['Esc', 'Tạm dừng'],
];

export function GuideDialog(props: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={props.open} title="Cách điều khiển" onClose={props.onClose}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        {CONTROLS.map(([keys, action]) => (
          <div key={keys} className="contents">
            <dt className="font-semibold">{keys}</dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
      <DialogActions>
        <Button onClick={props.onClose}>Đã hiểu</Button>
      </DialogActions>
    </Dialog>
  );
}

/** "Về danh sách chương" continues as "Thoát về danh sách chương". */
function ExitText() {
  const label = useContext(ExitLabelContext);
  return label.charAt(0).toLowerCase() + label.slice(1);
}

export function PauseDialog(props: {
  open: boolean;
  onResume: () => void;
  onGuide: () => void;
  onSettings: () => void;
  onExit: () => void;
}) {
  return (
    <Dialog open={props.open} title="Đang tạm dừng" onClose={props.onResume}>
      <div className="grid gap-3">
        <Button variant="primary" onClick={props.onResume}>
          Tiếp tục
        </Button>
        <Button variant="outline" onClick={props.onGuide}>
          Hướng dẫn
        </Button>
        <Button variant="outline" onClick={props.onSettings}>
          Cài đặt
        </Button>
        <Button variant="outline" onClick={props.onExit}>
          Thoát <ExitText />
        </Button>
      </div>
    </Dialog>
  );
}

const QUALITY: Record<Quality, string> = { low: 'Thấp', medium: 'Trung bình', high: 'Cao' };

export function SettingsDialog(props: {
  open: boolean;
  settings: Settings;
  /** false when the browser refused to remember them (US-21 AC2) */
  saved: boolean;
  onChange: (settings: Settings) => void;
  onClose: () => void;
}) {
  const { settings, onChange } = props;
  return (
    <Dialog open={props.open} title="Cài đặt" onClose={props.onClose}>
      {!props.saved && (
        <Notice kind="error">
          Cài đặt có hiệu lực cho lần chơi này nhưng trình duyệt chưa lưu lại được.
        </Notice>
      )}
      <Field label={`Âm lượng: ${settings.volume}`}>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={settings.volume}
          className="w-full accent-river"
          onChange={(e) => onChange({ ...settings, volume: Number(e.target.value) })}
        />
      </Field>
      <label className="flex items-center gap-3 font-medium">
        <input
          type="checkbox"
          className="size-5 accent-river"
          checked={settings.muted}
          onChange={(e) => onChange({ ...settings, muted: e.target.checked })}
        />
        Tắt tiếng
      </label>
      <Field label="Chất lượng đồ họa" hint="Áp dụng ngay. Chọn Thấp nếu hình bị giật.">
        <Select
          value={settings.quality}
          onChange={(e) => onChange({ ...settings, quality: e.target.value as Quality })}
        >
          {Object.entries(QUALITY).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <DialogActions>
        <Button onClick={props.onClose}>Xong</Button>
      </DialogActions>
    </Dialog>
  );
}
