import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { IconButton } from './Button'

export interface Column<T> {
  key: string
  header: string
  cell: (row: T) => ReactNode
  className?: string
  /** Heads the card on phones. The first column does, unless another one says so. */
  heads?: boolean
}

interface TableProps<T> {
  caption: string
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
}

/**
 * Rows and columns from 640 px up, scrolling sideways inside its own frame when it must. On phones every row is a card
 * with its columns named, so nothing is off the edge. The roles are spelt out because changing how a table is laid out
 * makes some browsers forget that it is one.
 */
export function Table<T>({ caption, columns, rows, rowKey }: TableProps<T>) {
  const head = columns.find((c) => c.heads) ?? columns[0]
  return (
    <div role="region" aria-label={caption} tabIndex={0} className="overflow-x-auto rounded-md">
      <table role="table" className="w-full border-collapse text-left text-body max-sm:block">
        <caption className="sr-only">{caption}</caption>
        <thead role="rowgroup" className="max-sm:sr-only">
          <tr role="row" className="border-b border-line text-small text-ink-3">
            {columns.map((c) => <th key={c.key} role="columnheader" scope="col" className={cn('px-3 py-2.5 font-semibold whitespace-nowrap', c.className)}>{c.header}</th>)}
          </tr>
        </thead>
        <tbody role="rowgroup" className="divide-y divide-line max-sm:block">
          {rows.map((row) => (
            <tr key={rowKey(row)} role="row" className="transition-colors duration-100 hover:bg-hover/50 max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-4 max-sm:gap-y-3 max-sm:px-2 max-sm:py-4">
              {columns.map((c) => (
                <td
                  key={c.key}
                  role="cell"
                  className={cn('px-3 py-3', c.className, 'max-sm:min-w-0 max-sm:p-0 max-sm:text-left max-sm:whitespace-normal', (c === head || !c.header) && 'max-sm:col-span-2', c === head && 'max-sm:order-first')}
                >
                  {c !== head && c.header && <span aria-hidden className="mb-1 block text-small text-ink-3 sm:hidden">{c.header}</span>}
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Pagination({ page, pageCount, onPageChange }: { page: number; pageCount: number; onPageChange: (page: number) => void }) {
  return (
    <nav aria-label="Pages" className="flex items-center justify-end gap-2">
      <span aria-live="polite" className="tabular mr-1 text-small text-ink-2">Page {page} of {pageCount}</span>
      <IconButton icon={ChevronLeft} label="Previous page" size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPageChange(page - 1)} />
      <IconButton icon={ChevronRight} label="Next page" size="sm" variant="secondary" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)} />
    </nav>
  )
}
