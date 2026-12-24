import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { mediaStorage } from '@/data/mediaStore'
import type { Sample } from '@/data/samples'
import { MEDIA_MAX, startChoices, withCategory, type DraftChoices, type ReportDraft, type Triage } from '@/domain/reporting'
import type { Category, CategoryId, MediaAsset } from '@/domain/types'

interface Draft extends ReportDraft {
  /** The account that started it. Null while a guest is writing. */
  owner: string | null
  sample: Pick<Sample, 'body' | 'area' | 'place'> | null
  triage: Triage | null
  choices: DraftChoices | null
  /** `draftKey` of the version the AI read. */
  checkedKey: string | null
}

interface DraftState extends Draft {
  /** Hands a guest's draft to the account that signs in. Drops one that belongs to somebody else. */
  claim: (viewerId: string | null) => void
  update: (changes: Partial<ReportDraft>) => void
  addMedia: (items: MediaAsset[]) => void
  removeMedia: (id: string) => void
  /** Fills empty answers from a sample. Never overwrites something the person typed. */
  useSample: (sample: Sample) => void
  finishCheck: (triage: Triage, key: string, categories: Category[]) => void
  choose: (changes: Partial<Omit<DraftChoices, 'category'>>) => void
  chooseCategory: (category: CategoryId, categories: Category[]) => void
  /** Empties the draft and deletes its files. */
  discard: () => void
  /** Empties the draft after sending. The files now belong to the report. */
  complete: () => void
}

const blank: Draft = { owner: null, media: [], body: '', position: null, area: null, place: '', placeAt: null, sample: null, triage: null, choices: null, checkedKey: null }

const fileKeys = (media: MediaAsset[]) => media.flatMap((m) => (m.source === 'upload' ? m.fileKey : []))
const forget = (media: MediaAsset[]) => void mediaStorage.remove(fileKeys(media)).catch(() => undefined)

/** A report being written. Saved as you go, so a dropped call or a flat battery costs nothing. */
export const useDraft = create<DraftState>()(
  persist(
    (set, get) => ({
      ...blank,
      claim: (viewerId) => {
        const { owner, media } = get()
        if (owner === viewerId) return
        if (owner === null) return set({ owner: viewerId })
        forget(media)
        set({ ...blank, owner: viewerId })
      },
      update: (changes) => set((s) => ({ ...changes, ...(changes.place !== undefined && { placeAt: changes.position ?? s.position }) })),
      addMedia: (items) => set((s) => ({ media: [...s.media, ...items].slice(0, MEDIA_MAX) })),
      removeMedia: (id) => {
        forget(get().media.filter((m) => m.id === id))
        set((s) => ({ media: s.media.filter((m) => m.id !== id) }))
      },
      useSample: (sample) =>
        set((s) => {
          const untouched = (value: string | null, was?: string) => !value?.trim() || value === was
          const drawn: MediaAsset = { ...sample.media, id: crypto.randomUUID() }
          const wholePlace = untouched(s.place, s.sample?.place) && untouched(s.area, s.sample?.area)
          return {
            // One sample at a time. Photos the person added stay.
            media: [...s.media.filter((m) => m.source === 'upload'), drawn].slice(-MEDIA_MAX),
            body: untouched(s.body, s.sample?.body) ? sample.body : s.body,
            ...(wholePlace && { area: sample.area, place: sample.place, position: sample.position, placeAt: sample.position }),
            sample: { body: sample.body, area: sample.area, place: sample.place },
          }
        }),
      finishCheck: (triage, checkedKey, categories) => set((s) => ({ triage, checkedKey, choices: startChoices(triage, categories, s.triage && s.choices ? { triage: s.triage, choices: s.choices } : null) })),
      choose: (changes) => set((s) => ({ choices: s.choices && { ...s.choices, ...changes } })),
      chooseCategory: (category, categories) => set((s) => ({ choices: s.choices && withCategory(s.choices, category, categories) })),
      discard: () => {
        forget(get().media)
        set((s) => ({ ...blank, owner: s.owner }))
      },
      complete: () => set((s) => ({ ...blank, owner: s.owner })),
    }),
    { name: 'citypulse.draft', version: 1 },
  ),
)

export const draftStarted = (d: Pick<Draft, 'body' | 'media'>) => Boolean(d.body.trim() || d.media.length)
