// @description 轻提示：全局单例，push(text, kind) 推送，3 秒自动消失；渲染在 components/global/UiToast.vue
// @see ../../quiz-v2-目录树.md
export interface ToastItem {
  id: number
  text: string
  kind: 'info' | 'ok' | 'err'
}

export function useToast() {
  const list = useState<ToastItem[]>('ui-toast', () => [])

  function push(text: string, kind: ToastItem['kind'] = 'info'): void {
    const id = Date.now() + Math.random()
    list.value.push({ id, text, kind })
    setTimeout(() => {
      list.value = list.value.filter(t => t.id !== id)
    }, 3000)
  }

  return { push }
}
