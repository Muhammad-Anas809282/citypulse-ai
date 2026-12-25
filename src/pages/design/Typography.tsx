// This page shows every width, so it needs the whole font. The rest of the app uses a small part of it.
import '@fontsource-variable/archivo/wdth.css'
import { useState } from 'react'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader, Section } from '@/components/PageHeader'
import { Card, Field, Input, Segmented } from '@/components/ui'

const scale = [
  { name: 'Display', className: 'display-face text-display', use: 'Landing and brand moments', sample: 'Monsoon ready' },
  { name: 'Heading 1', className: 'display-face text-h1', use: 'One per screen', sample: 'Incoming reports' },
  { name: 'Heading 2', className: 'display-face text-h2', use: 'Sections and dialogs', sample: 'Open drains in District Central' },
  { name: 'Heading 3', className: 'display-face text-h3', use: 'Card titles', sample: 'Signal dark at Shaheen Complex' },
  { name: 'Body', className: 'text-body', use: 'Everything people read', sample: 'Water is entering ground-floor homes on Street 14. The pump has not run since Fajr.' },
  { name: 'Small', className: 'text-small', use: 'Hints and metadata', sample: 'Reported from Orangi Town, 42 confirmations' },
  { name: 'Caption', className: 'text-caption font-semibold', use: 'Badges and table keys', sample: 'Under review' },
]

const widths = { narrow: '75%', normal: '108%', wide: '125%' }

export default function Typography() {
  const [text, setText] = useState('Shahrah-e-Faisal is clear')
  const [width, setWidth] = useState<keyof typeof widths>('normal')
  return (
    <>
      <PageHeader title="Typography" description="Road-sign clarity for headings, government-form clarity for text, and Nastaliq for Urdu." />

      <div className="grid gap-5 lg:grid-cols-2">
        <Reveal from="left" className="grid">
          <Card className="p-6 sm:p-8">
            <p className="display-face text-[5.5rem] leading-none tracking-[-0.04em]">Aa</p>
            <h2 className="mt-5 text-h2">Archivo</h2>
            <p className="mt-1 text-body text-ink-2">Headings, figures and the wordmark. Set slightly wide, so it reads like a direction board from across a room.</p>
            <p className="display-face tabular mt-5 border-t border-line pt-5 text-h2">0123456789</p>
          </Card>
        </Reveal>
        <Reveal from="right" className="grid">
          <Card className="p-6 sm:p-8">
            <p className="text-[5.5rem] leading-none tracking-[-0.03em]">Aa</p>
            <h2 className="mt-5 text-h2">Public Sans</h2>
            <p className="mt-1 text-body text-ink-2">Body, forms and tables. It was drawn for public services, so long forms and small labels stay legible.</p>
            <p className="tabular mt-5 border-t border-line pt-5 text-h2">KHI-2041, 18:42</p>
          </Card>
        </Reveal>
      </div>

      <Section title="Try the headline face" description="Archivo has a width axis. We use the middle setting everywhere; the others are for posters and maps." from="centre">
        <Card className="p-6">
          <div className="flex flex-wrap items-end gap-4">
            <Field label="Your text" className="min-w-56 flex-1"><Input value={text} maxLength={60} onChange={(e) => setText(e.target.value)} /></Field>
            <Segmented label="Width" value={width} onValueChange={setWidth} options={[{ value: 'narrow', label: 'Narrow' }, { value: 'normal', label: 'Normal' }, { value: 'wide', label: 'Wide' }]} />
          </div>
          <p style={{ fontStretch: widths[width] }} className="display-face mt-7 min-h-[1.1em] text-display break-words transition-[font-stretch] duration-300 ease-out">{text || 'Type something'}</p>
        </Card>
      </Section>

      <Section title="Scale" description="Seven sizes. If a layout seems to need an eighth, change the layout.">
        <Card padded={false} className="divide-y divide-line">
          {scale.map((s) => (
            <div key={s.name} className="grid gap-x-8 gap-y-2 px-5 py-5 md:grid-cols-[11rem_1fr] md:items-baseline">
              <div>
                <p className="text-body font-semibold">{s.name}</p>
                <p className="text-small text-ink-3">{s.use}</p>
              </div>
              <p className={s.className}>{s.sample}</p>
            </div>
          ))}
        </Card>
      </Section>

      <Section title="Urdu" description="Nastaliq needs about twice the line height of Latin text. Set lang and dir on the element so screen readers and punctuation behave." from="right">
        <Card className="grid gap-6 p-6 md:grid-cols-2 md:items-center">
          <div>
            <p className="display-face text-h1">The city’s pulse</p>
            <p className="mt-2 text-body text-ink-2">Noto Nastaliq Urdu, bold for titles and regular for text.</p>
          </div>
          <div lang="ur" dir="rtl" className="font-urdu">
            <p className="text-[2.25rem] leading-[2.1] font-bold">شہر کی نبض</p>
            <p className="text-[1.125rem] leading-[2.3] text-ink-2">سڑک پر پانی کھڑا ہے، براہِ کرم متبادل راستہ اختیار کریں۔</p>
          </div>
        </Card>
      </Section>
    </>
  )
}
