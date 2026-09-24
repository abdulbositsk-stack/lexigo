import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { readFileAsText } from './util'

// Text extraction from uploaded vocabulary files (.pdf, .docx, plain text).

let pdfjsPromise = null
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
      return lib
    })
  }
  return pdfjsPromise
}

// PDF -> text, keeping LINES intact: pdf.js gives positioned fragments, so a
// new line starts whenever the vertical position changes. Line breaks matter:
// a unit-name line inside the PDF must survive for the AI.
export async function extractPdfText(file) {
  const pdfjsLib = await loadPdfjs()
  const data = new Uint8Array(await file.arrayBuffer())
  const pdf = await pdfjsLib.getDocument({ data }).promise
  let text = ''
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p)
    const tc = await page.getTextContent()
    let lastY = null
    let line = []
    for (const it of tc.items) {
      const y = Math.round((it.transform && it.transform[5]) || 0)
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        text += line.join(' ').trim() + '\n'
        line = []
      }
      if (it.str && it.str.trim()) line.push(it.str)
      lastY = y
    }
    if (line.length) text += line.join(' ').trim() + '\n'
  }
  return text
}

export async function extractDocxText(file) {
  const mod = await import('mammoth/mammoth.browser')
  const mammoth = mod.default || mod
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
  return result.value || ''
}

export const isPdfFile = (file) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
export const isDocxFile = (file) => /\.docx$/i.test(file.name)

// Any supported file -> plain text.
export async function extractFileText(file) {
  if (isPdfFile(file)) return extractPdfText(file)
  if (isDocxFile(file)) return extractDocxText(file)
  return readFileAsText(file)
}
