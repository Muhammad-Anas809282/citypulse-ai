import { Fragment, useEffect } from 'react'
import { shortcuts } from '@/config/shortcuts'
import { isLive } from '@/lib/mode'
import { useUi } from '@/store/ui'
import { Dialog } from '../ui/Overlay'

const Key = ({ children }: { children: string }) => <kbd className="inline-grid h-7 min-w-7 place-items-center rounded-sm border border-line bg-sunken px-1.5 font-sans text-small font-semibold text-ink-2">{children}</kbd>

/** Every shortcut in one list. Opened with Ctrl/Cmd + slash, or from search. */
export function KeyboardHelp() {
  const { keysOpen, setKeysOpen } = useUi()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key !== '/') return
      e.preventDefault()
      setKeysOpen(!useUi.getState().keysOpen)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setKeysOpen])
  return (
    <Dialog open={keysOpen} onOpenChange={setKeysOpen} title="Keyboard shortcuts" description="Every screen also works with Tab, Enter and Space alone.">
      <div className="grid gap-5 pb-5">
        {shortcuts.filter((g) => !isLive || g.group !== 'Guided demo').map((g) => (
          <section key={g.group}>
            <h3 className="text-h3">{g.group}</h3>
            <dl className="mt-1 divide-y divide-line">
              {g.items.map((s) => (
                <div key={s.does} className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-body text-ink-2">{s.does}</dt>
                  <dd className="flex shrink-0 flex-wrap justify-end gap-1">{s.keys.map((together) => <span key={together.join()} className="flex items-center gap-1">{together.map((k, i) => <Fragment key={k}>{i > 0 && <span className="sr-only">and</span>}<Key>{k}</Key></Fragment>)}</span>)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  )
}
