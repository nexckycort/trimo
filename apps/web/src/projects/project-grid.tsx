import { useVirtualizer } from '@tanstack/react-virtual'
import {
  type FocusEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from 'react'
import { strings } from '@/i18n/strings'
import { ProjectCard } from './project-card'
import type { IndexEntry } from './projects-index'

const MIN_CARD_PX = 240
const GAP_PX = 24
const CAPTION_PX = 56

export function ProjectGrid({ projects }: { projects: readonly IndexEntry[] }) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const width = useWidth(scrollRef)
  const columns = Math.max(
    1,
    Math.floor((width + GAP_PX) / (MIN_CARD_PX + GAP_PX))
  )
  const cardWidth = (width - GAP_PX * (columns - 1)) / columns
  const rowHeight = Math.ceil((cardWidth * 9) / 16) + CAPTION_PX + GAP_PX
  const rows = Math.ceil(projects.length / columns)
  // oxlint-disable-next-line react/incompatible-library -- the virtualizer re-renders the grid on scroll by itself
  const virtualizer = useVirtualizer({
    count: rows,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: 2,
  })
  const [focus, setFocus] = useState({ index: 0, moved: false })
  const active = Math.min(focus.index, projects.length - 1)
  const [now] = useState(Date.now)

  useEffect(() => {
    virtualizer.measure()
  }, [virtualizer, rowHeight])

  const rendered = virtualizer
    .getVirtualItems()
    .map((row) => row.index)
    .join()
  useEffect(() => {
    if (!focus.moved || !scrollRef.current?.contains(document.activeElement))
      return
    scrollRef.current
      ?.querySelector<HTMLElement>(`[data-project-index="${focus.index}"]`)
      ?.focus()
  }, [focus, rendered])

  const onFocus = (event: FocusEvent) => {
    const index = cardIndex(event.target)
    if (index !== null && index !== focus.index)
      setFocus({ index, moved: false })
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (cardIndex(event.target) === null) return
    const next = nextIndex(event.key, active, columns, projects.length)
    if (next === null) return
    event.preventDefault()
    virtualizer.scrollToIndex(Math.floor(next / columns))
    setFocus({ index: next, moved: true })
  }

  return (
    <div ref={scrollRef} className='min-h-0 flex-1 overflow-y-auto px-6 py-6'>
      <ul
        aria-label={strings.webProjects.listLabel}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        className='relative w-full'
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().flatMap((row) =>
          projects
            .slice(row.index * columns, (row.index + 1) * columns)
            .map((project, column) => {
              const index = row.index * columns + column
              return (
                <li
                  key={project.id}
                  aria-posinset={index + 1}
                  aria-setsize={projects.length}
                  className='absolute top-0 left-0'
                  style={{
                    width: cardWidth,
                    transform: `translate(${column * (cardWidth + GAP_PX)}px, ${row.start}px)`,
                  }}
                >
                  <ProjectCard
                    project={project}
                    index={index}
                    tabIndex={index === active ? 0 : -1}
                    now={now}
                  />
                </li>
              )
            })
        )}
      </ul>
    </div>
  )
}

const MOVES: Record<string, (current: number, columns: number) => number> = {
  ArrowRight: (current) => current + 1,
  ArrowLeft: (current) => current - 1,
  ArrowDown: (current, columns) => current + columns,
  ArrowUp: (current, columns) => current - columns,
  Home: () => 0,
  End: () => Number.MAX_SAFE_INTEGER,
}

const cardIndex = (target: EventTarget) =>
  target instanceof HTMLElement && target.dataset.projectIndex !== undefined
    ? Number(target.dataset.projectIndex)
    : null

const nextIndex = (
  key: string,
  current: number,
  columns: number,
  count: number
) => {
  const move = MOVES[key]
  if (!move) return null
  return Math.min(Math.max(move(current, columns), 0), count - 1)
}

const useWidth = (ref: { current: HTMLElement | null }) => {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const element = ref.current
    if (!element) return undefined
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}
