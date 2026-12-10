/**
 * Reactive confirm dialog singleton.
 * Call showConfirm(options) from anywhere — returns a Promise<boolean>.
 */
import { ref } from 'vue';

const state = ref({
  open: false,
  title: '',
  message: '',
  confirmText: '确定',
  cancelText: '取消',
  danger: false,
  actions: null,
  resolve: null
});

export function showConfirm({
  title = '确认操作',
  message = '确定要执行此操作吗？',
  confirmText = '确定',
  cancelText = '取消',
  danger = false
} = {}) {
  return new Promise((resolve) => {
    state.value = {
      open: true,
      title,
      message,
      confirmText,
      cancelText,
      danger,
      actions: null,
      resolve
    };
  });
}

/**
 * Multi-action confirm dialog — resolves with clicked action's `value`, or `null` if cancelled.
 * @param {Object} options
 * @param {string} options.title
 * @param {string} options.message
 * @param {string} [options.cancelText='取消']
 * @param {boolean} [options.danger=false]
 * @param {Array<{ label: string, value: string, variant?: 'secondary' | 'primary' | 'danger' }>} options.actions
 * @returns {Promise<string | null>}
 */
export function showConfirmActions({
  title = '确认操作',
  message = '请选择操作方式',
  cancelText = '取消',
  danger = false,
  actions = []
} = {}) {
  return new Promise((resolve) => {
    state.value = {
      open: true,
      title,
      message,
      confirmText: '确定',
      cancelText,
      danger,
      actions,
      resolve
    };
  });
}

export function useConfirmState() {
  return state;
}
