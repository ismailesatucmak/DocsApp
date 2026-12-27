import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { PartBar } from '../components/PartBar'
import { decodeText, prettyIfJson } from '../text/decodeText'
import { splitBlocks, type TextBlock } from '../text/textBlocks'
import { splitParts } from '../zoom/parts'
import { usePinchZoom } from '../zoom/usePinchZoom'
import { printableBlocks, useTextReader } from './text/useTextReader'
import type { RendererProps } from './types'
import './text.css'

/** Prose; every other text file is code or data and keeps its columns. */
const PROSE_EXTENSIONS = new Set(['txt', 'md', 'markdown', 'srt', 'vtt'])
/** Longer lines are wrapped even in code files; a line of millions of characters can't be scrolled sideways. */
const MAX_UNWRAPPED_LINE = 5000
/** Rough guesses for blocks that aren't laid out yet; the browser replaces them with real sizes. */
const CHARS_PER_WRAPPED_LINE = 45

/** Line height of the reading font (text.css). */
const LINE_PX = 26.4

/** Lines on screen: every line of the file, plus the extra ones long lines wrap into. */
const rowsOf = (block: TextBlock, wrapped: boolean) =>
  wrapped ? block.lines + Math.floor(block.text.length / CHARS_PER_WRAPPED_LINE) : block.lines

/**
 * The whole part is in the page, so find and select work across it, but `content-visibility` (text.css) lays out
 * only the blocks near the screen.
 */
const Block = memo(function Block({ block, index, wrapped }: { block: TextBlock; index: number; wrapped: boolean }) {
  return (
    <div className="text__block" data-block={index} style={{ '--rows': rowsOf(block, wrapped) } as CSSProperties}>
      {block.text}
    </div>
  )
})

export default function TextRenderer({ bytes, ext, onReady }: RendererProps) {
  const blocks = useMemo(() => {
    const text = decodeText(bytes)
    return splitBlocks(ext === 'json' ? prettyIfJson(text) : text)
  }, [bytes, ext])
  const longest = useMemo(() => blocks.reduce((max, block) => Math.max(max, block.longest), 0), [blocks])

  const scrollerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLPreElement>(null)
  const mono = !PROSE_EXTENSIONS.has(ext)
  const wrapped = !mono || longest > MAX_UNWRAPPED_LINE
  const starts = useMemo(() => splitParts(blocks.map((block) => rowsOf(block, wrapped) * LINE_PX)), [blocks, wrapped])
  const [part, setPart] = useState(0)
  usePinchZoom({ scrollerRef, stageRef, contentRef: bodyRef, layout: 'wrap', layoutKey: `${blocks.length}:${part}` })
  const { printing } = useTextReader({ blocks, starts, part, setPart, scrollerRef })
  const changePart = (next: number) => {
    setPart(next)
    scrollerRef.current?.scrollTo(0, 0)
  }

  useEffect(() => {
    requestAnimationFrame(() => onReady())
  }, [onReady])

  const partBlocks = blocks.slice(starts[part], starts[part + 1])
  const shownBlocks = printing ? printableBlocks(partBlocks) : partBlocks
  const className = ['text__body', mono && 'text__body--mono', !wrapped && 'text__body--unwrapped'].filter(Boolean).join(' ')
  return (
    <div className="renderer text">
      {shownBlocks.length < partBlocks.length && <p className="print-note">Metin uzun olduğu için yalnızca baş kısmı yazdırıldı.</p>}
      <PartBar label={`Bölüm ${part + 1} / ${starts.length}`} part={part} count={starts.length} onChange={changePart} />
      <div className="text__scroller" ref={scrollerRef}>
        <div ref={stageRef} className={wrapped ? 'text__stage' : 'text__stage zoom-stage'}>
          {/* Blocks that aren't laid out don't widen the page, so the longest line sets the width up front. */}
          <pre ref={bodyRef} className={className} style={wrapped ? undefined : { minWidth: `${longest}ch` }}>
            {shownBlocks.map((block, i) => (
              <Block key={(starts[part] ?? 0) + i} index={(starts[part] ?? 0) + i} block={block} wrapped={wrapped} />
            ))}
          </pre>
        </div>
      </div>
    </div>
  )
}
