import { motion } from 'motion/react'
import { useMemo } from 'react'
import type { ReportDraft, Triage } from '@/domain/reporting'
import type { MediaAsset } from '@/domain/types'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'
import { isUrdu } from '../community/UserText'
import { isUpload, MediaImage } from '../media/MediaImage'
import { AiTag } from '../ui'


/** A lit edge that travels down and back while the model reads. */
const Sweep = () => (
  <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
    <span className="absolute inset-0 animate-[scan_1.5s_var(--ease-in-out)_infinite_alternate] border-b-2 border-ai bg-linear-to-t from-ai/40 to-transparent to-45% motion-reduce:hidden" />
  </span>
)

const corners = ['top-0 left-0 border-t-3 border-l-3 rounded-tl-sm', 'top-0 right-0 border-t-3 border-r-3 rounded-tr-sm', 'bottom-0 left-0 border-b-3 border-l-3 rounded-bl-sm', 'right-0 bottom-0 border-r-3 border-b-3 rounded-br-sm']

function PhotoScan({ media, triage, scanning }: { media: MediaAsset; triage: Triage | null; scanning: boolean }) {
  const detections = triage?.detections[media.id] ?? []
  return (
    <figure>
      <div className="relative aspect-8/5 overflow-hidden rounded-md">
        <MediaImage media={media} />
        {scanning && <Sweep />}
        {detections.map((d, i) => (
          <motion.span
            key={d.label + i}
            aria-hidden
            initial={{ opacity: 0, scale: 1.12 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, delay: i * 0.12, ease: ease.out }}
            className="absolute"
            style={{ left: `${d.box.x}%`, top: `${d.box.y}%`, width: `${d.box.width}%`, height: `${d.box.height}%` }}
          >
            {corners.map((c) => <span key={c} className={cn('absolute size-4 border-white sm:size-5', c)} />)}
            <span className="tabular absolute -top-2.5 -left-1 grid size-5 place-items-center rounded-sm bg-ai text-caption font-bold text-on-ai">{i + 1}</span>
          </motion.span>
        ))}
      </div>
      {detections.length > 0 && (
        <figcaption>
          <ol className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-small text-ink-2">
            {detections.map((d, i) => (
              <li key={d.label + i} className="flex items-center gap-1.5"><span aria-hidden className="tabular grid size-5 place-items-center rounded-sm bg-ai-soft text-caption font-bold text-ai-ink">{i + 1}</span>{d.label} <span className="tabular text-ink-3">{Math.round(d.confidence * 100)}%</span></li>
            ))}
          </ol>
        </figcaption>
      )}
    </figure>
  )
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The person's own words, with the ones the model relied on marked. */
function Words({ body, evidence, scanning }: { body: string; evidence: string[]; scanning: boolean }) {
  const parts = useMemo(() => {
    if (!evidence.length) return [body]
    const longestFirst = [...evidence].sort((a, b) => b.length - a.length).map(escape)
    return body.split(new RegExp(`(${longestFirst.join('|')})`, 'gi'))
  }, [body, evidence])
  return (
    <div className="relative overflow-hidden rounded-md bg-sunken p-4">
      {scanning && <Sweep />}
      <p dir="auto" lang={isUrdu(body) ? 'ur' : undefined} className={cn('relative max-w-prose text-[1.0625rem] wrap-anywhere', isUrdu(body) ? 'font-urdu leading-[2.3]' : 'leading-relaxed')}>
        {parts.map((part, i) => (i % 2 ? <mark key={i} className="rounded-sm bg-ai-soft px-0.5 font-semibold text-ai-ink">{part}</mark> : part))}
      </p>
    </div>
  )
}

/**
 * What the simulated AI is looking at. It can only see the drawn demo photos, so it never draws
 * boxes on a photo someone added, and says so.
 */
export function ScanView({ draft, triage, scanning }: { draft: ReportDraft; triage: Triage | null; scanning: boolean }) {
  const seen = draft.media.find((m) => !isUpload(m))
  const uploads = draft.media.filter(isUpload)
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3"><h2 className="text-h3">{scanning ? 'Reading your report' : 'What the AI read'}</h2><AiTag /></div>
      {seen && <PhotoScan media={seen} triage={triage} scanning={scanning} />}
      <Words body={draft.body} evidence={triage?.evidence ?? []} scanning={scanning && !seen} />
      {uploads.length > 0 && (
        <div className="flex items-center gap-3">
          <div className="flex shrink-0 gap-1.5">{uploads.map((m) => <span key={m.id} className="block w-16 overflow-hidden rounded-sm aspect-8/5"><MediaImage media={m} /></span>)}</div>
          <p className="text-small text-ink-3">The demo AI cannot see photos you add. It read your words only. Your {uploads.length === 1 ? 'photo is' : 'photos are'} still sent with the report.</p>
        </div>
      )}
    </div>
  )
}
