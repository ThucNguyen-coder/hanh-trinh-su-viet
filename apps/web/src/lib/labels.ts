import type { FeedbackStatus, FeedbackType, Role } from '@su-viet/shared';

export const FEEDBACK_LABEL: Record<FeedbackType, string> = {
  history: 'Sai nội dung lịch sử',
  display: 'Lỗi hiển thị',
  other: 'Lỗi khác',
};
export const FEEDBACK_STATUS_LABEL: Record<FeedbackStatus, string> = {
  new: 'Mới',
  processing: 'Đang xử lý',
  done: 'Đã xử lý',
};
export const ROLE_LABEL: Record<Role, string> = {
  player: 'Người chơi',
  editor: 'Biên tập viên',
  admin: 'Quản trị viên',
};
