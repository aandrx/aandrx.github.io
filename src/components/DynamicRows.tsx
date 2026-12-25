import React from 'react'
import { extractParagraphs } from '@/lib/column-content'
import './dynamic-rows.css'

interface DynamicRowsProps {
  children?: React.ReactNode
  paragraphs?: readonly string[]
  columnWidth?: number
  columnGap?: number
  rowGap?: number
}

// DynamicColumns with the orientation flipped: whole paragraphs, in order, fill
// a row up to the available width and then start the next row below. It takes the
// same content and sizing props, so either component can replace the other. Not
// used by a page yet. CSS wrapping replaces the measurement columns need.
export default function DynamicRows({
  children,
  paragraphs: providedParagraphs,
  columnWidth = 200,
  columnGap = 40,
  rowGap = 40,
}: Readonly<DynamicRowsProps>) {
  const paragraphs = providedParagraphs ?? extractParagraphs(children)
  return (
    <div className="dynamic-rows" style={{ columnGap, rowGap }}>
      {paragraphs.length
        ? paragraphs.map((text, index) => <p key={index} style={{ width: columnWidth }}>{text || '\u00a0'}</p>)
        : children}
    </div>
  )
}
