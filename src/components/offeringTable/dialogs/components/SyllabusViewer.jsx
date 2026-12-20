import { useEffect, useRef, useState } from "react"

import PdfViewer from "./PdfViewer"
import DocxViewer from "./DocxViewer"

import { Info } from "lucide-react"


function SyllabusViewer({
    url,
    contentType,
    currentPageIndex,
    onPageCountChange = () => {},
    onClick = null
}) {
    const viewportRef = useRef(null)

    const [viewportSize, setViewportSize] = useState({
        width: 0,
        height: 0
    })

    // Measure available document viewport.
    useEffect(() => {
        if (!viewportRef.current) return

        let frameId

        const observer = new ResizeObserver((entries) => {
            const { width, height } = entries[0].contentRect

            cancelAnimationFrame(frameId)

            frameId = requestAnimationFrame(() => {
                setViewportSize({ width, height })
            })
        })

        observer.observe(viewportRef.current)

        return () => {
            observer.disconnect()
            cancelAnimationFrame(frameId)
        }
    }, [])

    const viewerProps = {
        url,
        currentPageIndex,
        viewportWidth: viewportSize.width,
        viewportHeight: viewportSize.height,
        onPageCountChange,
        onClick
    }

    // Render appropriate document viewer.
    function renderViewer() {
        let viewer

        if (contentType === "application/pdf") {
            viewer = <PdfViewer {...viewerProps} />
        } else if (
            contentType ===
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ) {
            viewer = <DocxViewer {...viewerProps} />
        } else {
            return <p>Unsupported format: {contentType}</p>
        }

        return (
            <>
                {contentType !== "application/pdf" && (
                    <div className="flex shrink-0 items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
                        <Info className="size-4 shrink-0" />
                        Word document previews may not perfectly reflect the original formatting and layout.
                    </div>
                )}

                <div
                    className="h-0 min-h-0 flex-1 w-full"
                    ref={viewportRef}
                >
                    {viewer}
                </div>
            </>
        )
    }

    return (
        <div className="flex h-full w-full flex-col overflow-hidden p-3">
            {renderViewer()}
        </div>
    )
}

export default SyllabusViewer