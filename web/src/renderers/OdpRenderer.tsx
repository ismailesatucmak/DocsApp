import { useEffect, useMemo, useRef } from 'react'
import { StatusView } from '../components/StatusView'
import { parseOdp, type OdpSlide } from '../odp/parseOdp'
import { blockPosition, useReadingPosition } from '../reader/useReadingPosition'
import { usePinchZoom } from '../zoom/usePinchZoom'
import type { RendererProps } from './types'
import './odp.css'

const position = blockPosition('.odp__slide')

function parseSafely(bytes: Uint8Array): OdpSlide[] | null {
  try {
    return parseOdp(bytes)
  } catch {
    return null
  }
}

/** OpenDocument presentations shown as a simplified outline: titles, text, pictures and tables per slide. */
export default function OdpRenderer({ bytes, onReady }: RendererProps) {
  const slides = useMemo(() => parseSafely(bytes), [bytes])

  const scrollerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const slidesRef = useRef<HTMLDivElement>(null)
  usePinchZoom({ scrollerRef, stageRef, contentRef: slidesRef, layout: 'wrap', layoutKey: slides, blocks: '.odp__slide' })
  useReadingPosition(scrollerRef, slides !== null, position)

  useEffect(() => {
    requestAnimationFrame(() => onReady())
  }, [onReady])

  if (!slides) {
    return <StatusView kind="error" title="Sunum açılamadı" message="Dosya bozuk olabilir." />
  }
  return (
    <div className="renderer odp">
      <div className="odp__scroller" ref={scrollerRef}>
        <div ref={stageRef}>
          <div ref={slidesRef}>
        <p className="odp__notice" role="note">
          Basitleştirilmiş görünüm: yerleşim ve renkler gösterilmez. Asıl görünüm için menüden "Başka uygulamada aç".
        </p>
        {slides.map((slide, index) => (
          <section key={index} className="odp__slide" aria-label={`Slayt ${index + 1}`}>
            <span className="odp__number">{index + 1}</span>
            {slide.title && <h2 className="odp__title">{slide.title}</h2>}
            {slide.lines.length > 0 && (
              <ul className="odp__lines">
                {slide.lines.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            )}
            {slide.images.map((src, i) => (
              <img key={i} className="odp__image" src={src} alt="" />
            ))}
            {slide.tables.map((rows, t) => (
              <table key={t} className="odp__table">
                <tbody>
                  {rows.map((row, r) => (
                    <tr key={r}>
                      {row.map((cell, c) => (
                        <td key={c}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </section>
        ))}
          </div>
        </div>
      </div>
    </div>
  )
}
