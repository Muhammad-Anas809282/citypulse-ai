import { useEffect, useRef } from 'react'

/**
 * For a row that scrolls sideways when it does not fit. Marks the sides where there is more, so the styles can fade
 * them, and brings the chosen item into view. It writes to the element, so scrolling draws nothing again.
 */
export function useEdges<T extends HTMLElement>(chosen: unknown) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const row = ref.current
    if (!row) return
    const mark = () => {
      const start = row.scrollLeft > 2
      const end = row.scrollLeft + row.clientWidth < row.scrollWidth - 2
      if (start || end) row.dataset.more = start && end ? 'both' : start ? 'start' : 'end'
      else delete row.dataset.more
    }
    mark()
    const watch = new ResizeObserver(mark)
    watch.observe(row)
    row.addEventListener('scroll', mark, { passive: true })
    return () => {
      watch.disconnect()
      row.removeEventListener('scroll', mark)
    }
  }, [])
  useEffect(() => {
    const row = ref.current
    const item = row?.querySelector<HTMLElement>('[data-state=active]')
    if (!row || !item) return
    const room = 32
    if (item.offsetLeft - room < row.scrollLeft) row.scrollTo({ left: item.offsetLeft - room, behavior: 'smooth' })
    else if (item.offsetLeft + item.offsetWidth + room > row.scrollLeft + row.clientWidth) row.scrollTo({ left: item.offsetLeft + item.offsetWidth + room - row.clientWidth, behavior: 'smooth' })
  }, [chosen])
  return ref
}
