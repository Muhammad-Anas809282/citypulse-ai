import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Reveal } from '@/components/motion/Reveal'
import { Badge, /* Button, */ Card, CardHeader } from '@/components/ui'
import { groupOf, type NavItem } from '@/config/navigation'
import { CURRENT_PHASE, phaseName } from '@/config/phases'
import { roleConfig } from '@/config/roles'
import { rolesWith } from '@/domain/access'

/** Stands in for a screen until its phase is built. States plainly what will be here. */
export function ModulePage({ item }: { item: NavItem }) {
  const siblings = groupOf(item.path)?.items.filter((i) => i.path !== item.path).slice(0, 4) ?? []
  return (
    <>
      <PageHeader title={item.label} description={`${item.summary}.`} aside={<Badge tone="primary">Phase {item.phase} of 10</Badge>} />
      <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Reveal from="left">
          <Card className="p-6 sm:p-8">
            <item.icon size={34} strokeWidth={1.6} aria-hidden className="text-primary" />
            <h2 className="mt-5 text-h2">Not built yet. Here is what it will do.</h2>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {item.features?.map((f) => <li key={f} className="py-3 text-body">{f}</li>)}
            </ul>
            <p className="mt-4 max-w-prose text-body text-ink-2">
              This screen arrives in phase {item.phase}, {phaseName(item.phase)}. The project is in phase {CURRENT_PHASE}, {phaseName(CURRENT_PHASE).toLowerCase()}, and each phase starts only after the one before it is approved.
            </p>
            {/* <Button asChild className="mt-6" trailingIcon={ArrowRight}><Link to="/design/components">See the components it will use</Link></Button> */}
          </Card>
        </Reveal>
        <Reveal from="right" className="grid gap-5">
          <Card>
            <CardHeader title="Who can open it" className="mb-2" />
            <ul className="grid gap-2">
              {rolesWith(item.requires).map((role) => {
                const { icon: Icon, label } = roleConfig[role]
                return <li key={role} className="flex items-center gap-2.5"><Icon size={18} aria-hidden className="text-ink-3" />{label}</li>
              })}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Nearby screens" className="mb-2" />
            <ul className="-mx-2">
              {siblings.map((s) => (
                <li key={s.path}>
                  <Link to={s.path} className="group flex min-h-11 items-center gap-2.5 rounded-md px-2 transition-colors duration-150 hover:bg-hover">
                    <s.icon size={18} aria-hidden className="text-ink-3" />
                    <span className="flex-1">{s.label}</span>
                    <ArrowRight size={16} aria-hidden className="text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </Reveal>
      </div>
    </>
  )
}
