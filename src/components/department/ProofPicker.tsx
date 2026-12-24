import { Camera, CircleAlert, CircleCheck, ImagePlus, Moon, ScanEye, TriangleAlert, UserRoundSearch, WandSparkles, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { askEvidence, type EvidenceReading } from '@/data/ai/readings/evidence'
import { afterPhoto } from '@/data/lifecycle'
import { mediaStorage } from '@/data/mediaStore'
import { PROOF_MAX } from '@/domain/operations'
import type { MediaAsset, Report } from '@/domain/types'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { ease } from '@/lib/motion'
import { useReading } from '@/lib/useReading'
import { BeforeAfter } from '../media/BeforeAfter'
import { isUpload, MediaImage } from '../media/MediaImage'
import { useFiles } from '../report/useAddFiles'
import { AiTag, Button, IconButton, Skeleton } from '../ui'

/** Files that were added and then not used must not stay behind in this browser. */
export const forgetFiles = (media: MediaAsset[]) => void mediaStorage.remove(media.filter(isUpload).map((m) => m.fileKey)).catch(() => undefined)

const verdictLook: Record<EvidenceReading['verdict'], typeof CircleCheck> = { match: CircleCheck, doubt: TriangleAlert, person: UserRoundSearch }

function Reading({ report, proof }: { report: Report; proof: MediaAsset[] }) {
  const { status, value: reading, retry } = useReading(() => askEvidence(report, proof), [report, proof])
  const quality = proof.filter(isUpload).flatMap((m) => m.quality ?? [])
  const tips = [
    ...(quality.some((q) => q.dark) ? [{ icon: Moon, text: 'One photo looks dark. Take it again with a light, or by day.' }] : []),
    ...(quality.some((q) => q.blurry) ? [{ icon: ScanEye, text: 'One photo looks blurred. A steady one will be believed sooner.' }] : []),
  ]
  if (!proof.length || (status === 'ready' && !reading)) return null
  // An older answer was about other photos, so it is never shown while the next one is on its way.
  if (status !== 'ready' || !reading) {
    return status === 'error'
      ? <div className="mt-3 flex flex-wrap items-center gap-3 text-body text-ink-2"><p className="min-w-48 flex-1">The AI check did not arrive. You can carry on without it: the citizen will compare the photos.</p><Button size="sm" variant="secondary" onClick={retry}>Try again</Button></div>
      : <div role="status" aria-label="The AI is looking at the photo" className="mt-3"><Skeleton className="h-20 rounded-md" /></div>
  }
  const Icon = verdictLook[reading.verdict]
  return (
    <div className="mt-3 grid gap-2">
      <div className="rounded-md bg-ai-soft p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><AiTag>Simulated AI check</AiTag>{reading.confidence !== null && <span className="tabular text-small font-semibold text-ai-ink">{Math.round(reading.confidence * 100)}% sure</span>}</div>
        <p className="mt-1.5 flex items-start gap-2 text-body"><Icon size={18} aria-hidden className="mt-0.5 shrink-0 text-ai-ink" />{reading.text}</p>
      </div>
      {tips.map(({ icon: Tip, text }) => <p key={text} className="flex items-start gap-2 text-small text-ink-2"><Tip size={16} aria-hidden className="mt-0.5 shrink-0 text-ink-3" />{text}</p>)}
    </div>
  )
}

/** Photos of the finished work. The first one is set beside the citizen's own photo, the way they will see it. */
export function ProofPicker({ report, media, onChange, error }: { report: Report; media: MediaAsset[]; onChange: (next: (media: MediaAsset[]) => MediaAsset[]) => void; error?: string }) {
  const latest = useRef(media)
  useEffect(() => {
    latest.current = media
  })
  const { add, busy, problem } = useFiles({
    count: () => latest.current.length,
    max: PROOF_MAX,
    add: (m) => onChange((list) => [...list, m]),
    by: 'the department',
    tooMany: `Up to ${PROOF_MAX} photos fit here, so the extra ones were left out.`,
  })
  const [over, setOver] = useState(false)
  const choose = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const demo = afterPhoto(report.media, `proof-${report.id}`)?.[0]
  const before = report.media.find((m) => isUpload(m) || !m.fixed)
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]) }
  const input = (ref: typeof choose, capture?: 'environment') => (
    <input ref={ref} type="file" accept="image/*" capture={capture} multiple={!capture} tabIndex={-1} aria-hidden className="hidden" onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = '' }} />
  )
  const message = error ?? problem
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)} onDrop={drop}>
      {input(choose)}{input(camera, 'environment')}
      {media[0] && before && <BeforeAfter before={before} after={media[0]} className="mb-3" />}
      {media.length > 0 && (
        <ul className="mb-3 grid grid-cols-3 gap-2">
          <AnimatePresence mode="popLayout" initial={false}>
            {media.map((m, i) => (
              <motion.li key={m.id} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }} transition={{ duration: 0.22, ease: ease.out }} className="relative aspect-8/5 overflow-hidden rounded-md bg-sunken">
                <MediaImage media={m} size="small" />
                <IconButton icon={X} label={`Remove photo ${i + 1}`} variant="secondary" size="sm" className="absolute top-1.5 right-1.5" onClick={() => { forgetFiles([m]); onChange((list) => list.filter((x) => x.id !== m.id)) }} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {media.length < PROOF_MAX && (
        <div className={cn('flex flex-wrap items-center gap-2 rounded-md border-2 border-dashed border-line-strong p-3 transition-colors duration-150', over && 'border-primary bg-primary-soft', error && 'border-critical')}>
          <Button size="sm" icon={Camera} className="hidden pointer-coarse:inline-flex" onClick={() => camera.current?.click()}>Take a photo</Button>
          <Button size="sm" variant="secondary" icon={ImagePlus} loading={busy} onClick={() => choose.current?.click()}>{media.length ? 'Add another' : 'Choose a photo'}</Button>
          {!isLive && demo && !media.some((m) => m.id === demo.id) && <Button size="sm" variant="ghost" icon={WandSparkles} onClick={() => onChange((list) => [...list, demo])}>Use a demo photo</Button>}
          <span className="text-small text-ink-3 pointer-coarse:hidden">or drop it here</span>
        </div>
      )}
      {message && <p role="alert" className="mt-2 flex items-start gap-1.5 text-small text-critical-ink"><CircleAlert size={15} aria-hidden className="mt-0.5 shrink-0" />{message}</p>}
      <Reading report={report} proof={media} />
    </div>
  )
}
