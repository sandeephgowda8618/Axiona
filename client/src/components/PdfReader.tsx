import React, { useEffect, useRef } from 'react'
import { SpecialZoomLevel, Viewer, Worker } from '@react-pdf-viewer/core'
import { defaultLayoutPlugin } from '@react-pdf-viewer/default-layout'
import { highlightPlugin } from '@react-pdf-viewer/highlight'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url'
import { useTheme } from '../contexts/ThemeContext'
import '@react-pdf-viewer/core/lib/styles/index.css'
import '@react-pdf-viewer/default-layout/lib/styles/index.css'
import '@react-pdf-viewer/highlight/lib/styles/index.css'

interface PdfReaderProps {
  url: string
  /** Where to open it; later page changes come from the reader */
  startPage: number
  /** Set to jump to a page; the number changes on every request so the same page can be asked for twice */
  jump: { page: number; request: number } | null
  onPage: (page: number) => void
  onTotal: (pages: number) => void
  /** Called with text the student selected */
  onAsk: (text: string) => void
}

const PdfReader: React.FC<PdfReaderProps> = ({ url, startPage, jump, onPage, onTotal, onAsk }) => {
  const { theme } = useTheme()
  const layout = defaultLayoutPlugin({ sidebarTabs: tabs => tabs })
  const highlight = highlightPlugin({
    renderHighlightTarget: props => (
      <button
        type="button"
        className="ax-btn ax-btn-main ax-ask"
        style={{ left: `${props.selectionRegion.left}%`, top: `${props.selectionRegion.top + props.selectionRegion.height}%` }}
        onClick={() => {
          onAsk(props.selectedText.trim().slice(0, 4000))
          props.cancel()
        }}
      >
        Ask the tutor
      </button>
    )
  })
  const jumpToPage = useRef(layout.toolbarPluginInstance.pageNavigationPluginInstance.jumpToPage)
  jumpToPage.current = layout.toolbarPluginInstance.pageNavigationPluginInstance.jumpToPage

  useEffect(() => {
    if (jump) jumpToPage.current(jump.page - 1)
  }, [jump?.request])

  return (
    <Worker workerUrl={workerUrl}>
      <Viewer
        key={url}
        fileUrl={url}
        plugins={[layout, highlight]}
        theme={theme}
        defaultScale={SpecialZoomLevel.PageWidth}
        initialPage={startPage - 1}
        onDocumentLoad={event => onTotal(event.doc.numPages)}
        onPageChange={event => onPage(event.currentPage + 1)}
        renderLoader={percent => <p className="ax-soft">Loading PDF… {Math.round(percent)}%</p>}
        renderError={() => <p role="alert" className="ax-notice ax-notice-bad">This PDF could not be opened.</p>}
      />
    </Worker>
  )
}

export default PdfReader
