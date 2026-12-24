import { Camera, CircleAlert, ImagePlus, LoaderCircle, Moon, Play, ScanEye, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { samples } from '@/data/samples'
import { BODY_MAX, bodyProblem, MEDIA_MAX } from '@/domain/reporting'
import type { MediaAsset } from '@/domain/types'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { ease } from '@/lib/motion'
import { useDraft } from '@/store/draft'
import { isUrdu } from '../community/UserText'
import { isUpload, MediaImage } from '../media/MediaImage'
import { Scene } from '../media/Scene'
import { clock } from '../media/VideoScene'
import { Button, Card, CardHeader, DemoTag, Field, IconButton, Textarea } from '../ui'
import { useAddFiles } from './useAddFiles'
import { WizardBody } from './WizardFrame'

const enter = { initial: { opacity: 0, scale: 0.95 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 0.97, transition: { duration: 0.12 } }, transition: { duration: 0.25, ease: ease.out } } as const

function MediaTile({ media, wide }: { media: MediaAsset; wide: boolean }) {
  const removeMedia = useDraft((s) => s.removeMedia)
  return (
    <motion.li layout {...enter} className={cn('relative aspect-8/5 overflow-hidden rounded-md bg-sunken', wide && 'col-span-2')}>
      <MediaImage media={media} />
      {media.kind === 'video' && <span className="tabular absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-sm bg-[#04181d]/80 px-1.5 py-0.5 text-caption font-semibold text-white"><Play size={12} fill="currentColor" aria-hidden />{clock(media.duration ?? 0)}</span>}
      <IconButton icon={X} label={`Remove: ${media.alt}`} variant="secondary" size="sm" onClick={() => removeMedia(media.id)} className="absolute top-2 right-2" />
    </motion.li>
  )
}

/** Advice from real measurements of the photo, not from the AI. */
function PhotoAdvice({ media }: { media: MediaAsset[] }) {
  const quality = media.filter(isUpload).flatMap((m) => m.quality ?? [])
  const tips = [
    ...(quality.some((q) => q.dark) ? [{ icon: Moon, text: 'One photo looks dark. If you can, take another with a light on the problem.' }] : []),
    ...(quality.some((q) => q.blurry) ? [{ icon: ScanEye, text: 'One photo looks blurred. A steady second photo would help the crew.' }] : []),
  ]
  if (!tips.length) return null
  return <ul className="mt-3 grid gap-1.5">{tips.map(({ icon: Icon, text }) => <li key={text} className="flex items-start gap-2 text-small text-ink-2"><Icon size={16} aria-hidden className="mt-0.5 shrink-0 text-ink-3" />{text}</li>)}</ul>
}

function MediaPicker() {
  const media = useDraft((s) => s.media)
  const { add, busy, problem } = useAddFiles()
  const [over, setOver] = useState(false)
  const choose = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const latest = useRef(add)
  useEffect(() => {
    latest.current = add
  })
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])]
      if (files.length) { e.preventDefault(); void latest.current(files) }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [])

  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]) }
  const input = (ref: typeof choose, capture?: 'environment') => (
    <input ref={ref} type="file" accept={isLive ? 'image/*' : 'image/*,video/*'} capture={capture} multiple={!capture} tabIndex={-1} aria-hidden className="hidden" onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = '' }} />
  )
  const buttons = (
    <div className="flex flex-wrap justify-center gap-2">
      <Button variant="primary" icon={Camera} className="hidden pointer-coarse:inline-flex" onClick={() => camera.current?.click()}>Take a photo</Button>
      <Button variant="secondary" icon={ImagePlus} loading={busy} onClick={() => choose.current?.click()}>{media.length ? 'Add another' : isLive ? 'Choose a photo' : 'Choose photo or video'}</Button>
    </div>
  )
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)} onDrop={drop}>
      {input(choose)}{input(camera, 'environment')}
      {media.length === 0 ? (
        <div className={cn('grid min-h-60 place-content-center justify-items-center gap-1 rounded-lg border-2 border-dashed border-line-strong bg-canvas p-6 text-center transition-[background-color,border-color] duration-150', over && 'border-primary bg-primary-soft')}>
          {busy ? <LoaderCircle size={32} aria-hidden className="animate-spin text-primary [animation-duration:600ms]" /> : <Camera size={32} strokeWidth={1.6} aria-hidden className={cn('text-primary transition-transform duration-200 ease-out', over && '-translate-y-1.5')} />}
          <h2 className="mt-3 text-h3">{over ? 'Drop to add' : 'Show us the problem'}</h2>
          <p className="mb-4 max-w-sm text-body text-ink-2">Up to {MEDIA_MAX} photos{!isLive && ' or short videos'}. <span className="pointer-coarse:hidden">You can also drop them here, paste one, or carry on without.</span><span className="hidden pointer-coarse:inline">You can also carry on without.</span></p>
          {buttons}
        </div>
      ) : (
        <div className={cn('rounded-lg transition-shadow duration-150', over && 'ring-2 ring-primary ring-offset-4 ring-offset-surface')}>
          <ul className="grid grid-cols-2 gap-2"><AnimatePresence mode="popLayout" initial={false}>{media.map((m, i) => <MediaTile key={m.id} media={m} wide={i === 0 && media.length !== 2} />)}</AnimatePresence></ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="tabular text-small text-ink-3">{media.length} of {MEDIA_MAX}</p>
            {media.length < MEDIA_MAX && buttons}
          </div>
          <PhotoAdvice media={media} />
        </div>
      )}
      {problem && <p role="alert" className="mt-3 flex items-start gap-1.5 text-small text-critical-ink"><CircleAlert size={15} aria-hidden className="mt-0.5 shrink-0" />{problem}</p>}
    </div>
  )
}

function Samples() {
  const fillFrom = useDraft((s) => s.useSample)
  return (
    <Card>
      <CardHeader title="No photo with you?" description="Start from a sample. It fills in the words and the place too, and you can change all of it." action={<DemoTag>Demo</DemoTag>} />
      <ul className="grid grid-cols-3 gap-2 xl:grid-cols-2">
        {samples.map((sample) => (
          <li key={sample.id}>
            <button type="button" onClick={() => fillFrom(sample)} className="group block w-full rounded-md text-left transition-transform duration-150 ease-out active:scale-[0.98]">
              <span className="relative block aspect-8/5 overflow-hidden rounded-md">
                <Scene media={{ ...sample.media, id: sample.id }} className="transition-transform duration-500 ease-out group-hover:scale-105" />
                {sample.media.kind === 'video' && <span className="absolute inset-0 m-auto grid size-8 place-items-center rounded-full bg-[#04181d]/75 text-white"><Play size={14} fill="currentColor" aria-hidden className="translate-x-px" /></span>}
              </span>
              <span className="mt-1.5 block text-small font-semibold text-ink-2 group-hover:text-primary">{sample.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function EvidenceStep({ onNext }: { onNext: () => void }) {
  const { body, update } = useDraft()
  const [asked, setAsked] = useState(false)
  const field = useRef<HTMLDivElement>(null)
  const problem = bodyProblem(body)
  const left = BODY_MAX - body.trim().length
  const next = () => {
    if (!problem) return onNext()
    setAsked(true)
    field.current?.querySelector('textarea')?.focus()
  }
  return (
    <WizardBody aside={!isLive && <Samples />} onNext={next}>
      <Card className="grid gap-6 sm:p-6">
        <MediaPicker />
        <div ref={field}>
          <Field label="In your words" error={(asked && problem) || undefined} hint="Write in English, Urdu or Roman Urdu. Say what you see, and who it could hurt.">
            <Textarea dir="auto" lang={isUrdu(body) ? 'ur' : undefined} className={cn(isUrdu(body) && 'font-urdu leading-[2.3]')} rows={4} value={body} onChange={(e) => update({ body: e.target.value })} placeholder="The manhole cover is missing and you cannot see it at night." />
          </Field>
          {left < 100 && <p className={cn('tabular mt-1 text-right text-small text-ink-3', left < 0 && 'font-semibold text-critical-ink')}>{left < 0 ? `${-left} characters too long` : `${left} characters left`}</p>}
        </div>
      </Card>
    </WizardBody>
  )
}
