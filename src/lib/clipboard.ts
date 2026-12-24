import { toast } from '@/store/toast'

export async function copyText(text: string, label = text) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(`Copied ${label}`)
  } catch {
    toast.error('Copy failed', 'Your browser blocked clipboard access. Select the text and copy it by hand.')
  }
}
