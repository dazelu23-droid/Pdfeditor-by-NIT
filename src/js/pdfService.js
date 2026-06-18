import * as pdfjsLib from '../../node_modules/pdfjs-dist/build/pdf.mjs';
import { PDFDocument, rgb, StandardFonts } from '../../node_modules/pdf-lib/dist/pdf-lib.esm.min.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  '../vendor/pdf.worker.min.mjs',
  import.meta.url
).href;

function toUint8Array(data) {
  if (data instanceof Uint8Array) {
    return data;
  }
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  return new Uint8Array(data);
}

function base64ToBytes(base64Data) {
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export class PdfViewer {
  constructor(pdfCanvas, annotationCanvas) {
    this.pdfCanvas = pdfCanvas;
    this.annotationCanvas = annotationCanvas;
    this.pdfContext = pdfCanvas.getContext('2d');
    this.annotationContext = annotationCanvas.getContext('2d');
    this.pdfDoc = null;
    this.originalBytes = null;
    this.currentPage = 1;
    this.scale = 1.35;
    this.pageViewport = null;
  }

  async loadFromBytes(data) {
    const bytes = toUint8Array(data);
    this.originalBytes = bytes.slice();
    const loadingTask = pdfjsLib.getDocument({ data: this.originalBytes });
    this.pdfDoc = await loadingTask.promise;
    this.currentPage = 1;
    await this.renderCurrentPage();
    return this.pdfDoc.numPages;
  }

  async loadFromBase64(base64Data) {
    return this.loadFromBytes(base64ToBytes(base64Data));
  }

  get pageCount() {
    return this.pdfDoc ? this.pdfDoc.numPages : 0;
  }

  async renderCurrentPage() {
    if (!this.pdfDoc) {
      return;
    }

    const page = await this.pdfDoc.getPage(this.currentPage);
    const viewport = page.getViewport({ scale: this.scale });
    this.pageViewport = viewport;

    this.pdfCanvas.width = viewport.width;
    this.pdfCanvas.height = viewport.height;
    this.annotationCanvas.width = viewport.width;
    this.annotationCanvas.height = viewport.height;

    await page.render({
      canvasContext: this.pdfContext,
      viewport
    }).promise;
  }

  async goToPage(pageNumber) {
    if (!this.pdfDoc) {
      return;
    }

    this.currentPage = Math.min(Math.max(pageNumber, 1), this.pdfDoc.numPages);
    await this.renderCurrentPage();
  }

  zoomIn() {
    this.scale = Math.min(this.scale + 0.2, 3);
    return this.renderCurrentPage();
  }

  zoomOut() {
    this.scale = Math.max(this.scale - 0.2, 0.6);
    return this.renderCurrentPage();
  }

  async nextPage() {
    await this.goToPage(this.currentPage + 1);
  }

  async previousPage() {
    await this.goToPage(this.currentPage - 1);
  }

  getCanvasPoint(event) {
    const rect = this.annotationCanvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };
  }
}

export class AnnotationStore {
  constructor() {
    this.annotations = [];
    this.undoStack = [];
  }

  reset() {
    this.annotations = [];
    this.undoStack = [];
  }

  add(annotation) {
    this.annotations.push(annotation);
    this.undoStack = [];
  }

  forPage(pageNumber) {
    return this.annotations.filter((item) => item.page === pageNumber);
  }

  clearPage(pageNumber) {
    this.annotations = this.annotations.filter((item) => item.page !== pageNumber);
    this.undoStack = [];
  }

  undo() {
    if (this.annotations.length === 0) {
      return false;
    }

    const removed = this.annotations.pop();
    this.undoStack.push(removed);
    return true;
  }

  load(annotations) {
    this.annotations = Array.isArray(annotations) ? annotations.slice() : [];
    this.undoStack = [];
  }
}

export function drawAnnotations(context, annotations) {
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);

  for (const annotation of annotations) {
    if (annotation.type === 'highlight') {
      context.fillStyle = hexToRgba(annotation.color, 0.35);
      context.fillRect(annotation.x, annotation.y, annotation.width, annotation.height);
    }

    if (annotation.type === 'draw') {
      context.strokeStyle = annotation.color;
      context.lineWidth = annotation.lineWidth || 2;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.beginPath();
      annotation.points.forEach((point, index) => {
        if (index === 0) {
          context.moveTo(point.x, point.y);
        } else {
          context.lineTo(point.x, point.y);
        }
      });
      context.stroke();
    }

    if (annotation.type === 'text') {
      context.fillStyle = annotation.color;
      context.font = `${annotation.fontSize || 18}px Segoe UI, sans-serif`;
      context.fillText(annotation.text, annotation.x, annotation.y);
    }
  }
}

export async function exportAnnotatedPdf(originalBytes, annotations) {
  const pdfDoc = await PDFDocument.load(originalBytes);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();

  for (const annotation of annotations) {
    const pageIndex = annotation.page - 1;
    const page = pages[pageIndex];
    if (!page) {
      continue;
    }

    const { height } = page.getSize();
    const color = hexToRgb(annotation.color);

    if (annotation.type === 'highlight') {
      const pdfY = height - annotation.y - annotation.height;
      page.drawRectangle({
        x: annotation.x,
        y: pdfY,
        width: annotation.width,
        height: annotation.height,
        color: rgb(color.r, color.g, color.b),
        opacity: 0.35
      });
    }

    if (annotation.type === 'text') {
      page.drawText(annotation.text, {
        x: annotation.x,
        y: height - annotation.y,
        size: annotation.fontSize || 18,
        font,
        color: rgb(color.r, color.g, color.b)
      });
    }

    if (annotation.type === 'draw' && annotation.points.length > 1) {
      for (let i = 1; i < annotation.points.length; i += 1) {
        const start = annotation.points[i - 1];
        const end = annotation.points[i];
        page.drawLine({
          start: { x: start.x, y: height - start.y },
          end: { x: end.x, y: height - end.y },
          thickness: annotation.lineWidth || 2,
          color: rgb(color.r, color.g, color.b)
        });
      }
    }
  }

  return pdfDoc.save();
}

function hexToRgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;
}

function hexToRgb(hex) {
  const normalized = hex.replace('#', '');
  const value = normalized.length === 3
    ? normalized.split('').map((char) => char + char).join('')
    : normalized;

  const intValue = Number.parseInt(value, 16);
  return {
    r: ((intValue >> 16) & 255) / 255,
    g: ((intValue >> 8) & 255) / 255,
    b: (intValue & 255) / 255
  };
}
