import { useEffect, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { signInDemo, signInDemoAdmin, signInDemoOfficial } from '@/app/demo'
import { locate } from '@/config/navigation'
import { can } from '@/domain/access'
import { isLive } from '@/lib/mode'
import { cn } from '@/lib/cn'
import { useSession } from '@/store/session'
import { Reveal } from '../motion/Reveal'
import { useSite } from './site'

/** The page column. */
export const Column = ({ className, ...props }: ComponentProps<'div'>) => <div className={cn('mx-auto w-full max-w-[88rem] px-4 sm:px-8', className)} {...props} />

/** One part of the page, reachable from the menu. */
export function Part({ id, label, className, children, ...props }: ComponentProps<'section'> & { label?: string }) {
  return <section id={id} aria-label={label} tabIndex={id ? -1 : undefined} className={cn('py-20 outline-none sm:py-28', className)} {...props}>{children}</section>
}

export function PartTitle({ title, children, from = 'left', className }: { title: ReactNode; children?: ReactNode; from?: ComponentProps<typeof Reveal>['from']; className?: string }) {
  return (
    <Reveal from={from} className={cn('max-w-2xl', className)}>
      <h2 className="text-title">{title}</h2>
      {children && <p className="mt-5 max-w-[34rem] text-lead text-ink-2">{children}</p>}
    </Reveal>
  )
}

/** A link to part of a public page: glides there when the page is already open, and loads it when it is not. */
export function SectionLink({ page = '/', id, onClick, ...props }: Omit<ComponentProps<typeof Link>, 'to'> & { page?: string; id: string }) {
  const { goTo } = useSite()
  const here = useLocation().pathname === page
  const glide = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (!here || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    goTo(id)
  }
  return <Link to={`${page}#${id}`} onClick={glide} {...props} />
}

/**
 * A link into the platform. Visitors arrive as citizens, so someone who was last looking around as a
 * department is switched back when the screen needs it.
 */
export function EnterLink({ to, onClick, ...props }: ComponentProps<typeof Link> & { to: string }) {
  const { role, setRole } = useSession()
  const needs = locate(to.split('?')[0]!).requires
  return <Link to={to} onClick={(e) => { onClick?.(e); if (needs && !can(role, needs) && can('citizen', needs)) setRole('citizen') }} {...props} />
}

/** Opens a fictional person's own screen, with nobody having to sign in. */
export function useDemoDoor() {
  const navigate = useNavigate()
  // A live build has no fictional people, so a desk asks for its own sign-in.
  if (isLive) {
    const desk = () => void navigate('/staff/sign-in')
    return { citizen: () => void navigate('/citizen/feed'), department: desk, admin: desk }
  }
  return {
    citizen: () => { signInDemo(); void navigate('/citizen/feed') },
    department: (to = '/department/overview') => { signInDemoOfficial(); void navigate(to) },
    admin: () => { signInDemoAdmin(); void navigate('/admin/overview') },
  }
}

/** True once an element is close to the screen. Heavy parts of the page wait for it. */
export function useNear(ref: RefObject<Element | null>, margin = '700px'): boolean {
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (near || !ref.current) return
    const watch = new IntersectionObserver(([entry]) => entry!.isIntersecting && setNear(true), { rootMargin: margin })
    watch.observe(ref.current)
    return () => watch.disconnect()
  }, [near, ref, margin])
  return near
}

/** True while an element is on screen. Things that move by themselves stop when nobody can see them. */
export function useOnScreen(ref: RefObject<Element | null>): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const watch = new IntersectionObserver(([entry]) => setOn(entry!.isIntersecting))
    watch.observe(ref.current)
    return () => watch.disconnect()
  }, [ref])
  return on
}

/** A box with a fixed size that fills itself when it comes near. */
export function WhenNear({ className, waiting, children }: { className?: string; waiting?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const near = useNear(ref)
  return <div ref={ref} className={className}>{near ? children : waiting}</div>
}
