import {
  AnnotationStore,
  PdfViewer,
  drawAnnotations,
  exportAnnotatedPdf
} from './pdfService.js';

const state = {
  filePath: null,
  fileName: 'document.pdf',
  tool: 'select',
  color: '#facc15',
  isDrawing: false,
  draftAnnotation: null
};

const elements = {
  btnOpen: document.getElementById('btn-open'),
  btnSave: document.getElementById('btn-save'),
  btnPrev: document.getElementById('btn-prev'),
  btnNext: document.getElementById('btn-next'),
  btnUndo: document.getElementById('btn-undo'),
  btnClearPage: document.getElementById('btn-clear-page'),
  pageIndicator: document.getElementById('page-indicator'),
  fileName: document.getElementById('file-name'),
  statusText: document.getElementById('status-text'),
  emptyState: document.getElementById('empty-state'),
  viewerContainer: document.getElementById('viewer-container'),
  pdfCanvas: document.getElementById('pdf-canvas'),
  annotationCanvas: document.getElementById('annotation-canvas'),
  colorPicker: document.getElementById('color-picker'),
  toolButtons: Array.from(document.querySelectorAll('.tool-btn[data-tool]'))
};

const viewer = new PdfViewer(elements.pdfCanvas, elements.annotationCanvas);
const store = new AnnotationStore();

function setStatus(message) {
  elements.statusText.textContent = message;
}

function setTool(tool) {
  state.tool = tool;
  elements.toolButtons.forEach((button) => {
    button.classList.toggle('active', button.dataset.tool === tool);
  });
  elements.annotationCanvas.classList.toggle('select-mode', tool === 'select');
}

function updateControls() {
  const hasDocument = viewer.pageCount > 0;
  elements.btnSave.disabled = !hasDocument;
  elements.btnPrev.disabled = !hasDocument || viewer.currentPage <= 1;
  elements.btnNext.disabled = !hasDocument || viewer.currentPage >= viewer.pageCount;
  elements.btnUndo.disabled = store.annotations.length === 0;
  elements.btnClearPage.disabled = !hasDocument;
  elements.pageIndicator.textContent = hasDocument
    ? `${viewer.currentPage} / ${viewer.pageCount}`
    : '0 / 0';
}

function refreshAnnotations() {
  const pageAnnotations = store.forPage(viewer.currentPage);
  drawAnnotations(viewer.annotationContext, pageAnnotations);

  if (state.draftAnnotation) {
    drawAnnotations(viewer.annotationContext, [...pageAnnotations, state.draftAnnotation]);
  }
}

async function openPdf() {
  try {
    const result = await window.pdfEditor.openPdf();
    if (!result) {
      return;
    }

    store.reset();
    state.filePath = result.filePath;
    state.fileName = result.filePath.split(/[\\/]/).pop() || 'document.pdf';

    const pageCount = await viewer.loadFromBase64(result.data);
    elements.emptyState.classList.add('hidden');
    elements.viewerContainer.classList.remove('hidden');
    elements.fileName.textContent = state.fileName;
    refreshAnnotations();
    updateControls();
    setStatus(`Opened ${state.fileName} (${pageCount} pages)`);
  } catch (error) {
    setStatus(`Failed to open PDF: ${error.message}`);
  }
}

async function savePdf() {
  if (!viewer.originalBytes) {
    return;
  }

  try {
    setStatus('Saving PDF...');
    const editedBytes = await exportAnnotatedPdf(viewer.originalBytes, store.annotations);
    const base64 = bytesToBase64(editedBytes);

    let savePath = state.filePath;
    if (!savePath || !savePath.toLowerCase().endsWith('.pdf')) {
      savePath = null;
    }

    const defaultName = state.fileName.replace(/\.pdf$/i, '') + '-edited.pdf';
    const chosenPath = await window.pdfEditor.savePdf(savePath || defaultName);
    if (!chosenPath) {
      setStatus('Save cancelled');
      return;
    }

    await window.pdfEditor.writePdf(chosenPath, base64);
    state.filePath = chosenPath;
    state.fileName = chosenPath.split(/[\\/]/).pop() || defaultName;
    elements.fileName.textContent = state.fileName;
    setStatus(`Saved ${state.fileName}`);
  } catch (error) {
    setStatus(`Failed to save PDF: ${error.message}`);
  }
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function onPointerDown(event) {
  if (!viewer.pdfDoc || state.tool === 'select') {
    return;
  }

  const point = viewer.getCanvasPoint(event);
  state.isDrawing = true;

  if (state.tool === 'highlight') {
    state.draftAnnotation = {
      type: 'highlight',
      page: viewer.currentPage,
      x: point.x,
      y: point.y,
      width: 0,
      height: 0,
      color: state.color
    };
  }

  if (state.tool === 'draw') {
    state.draftAnnotation = {
      type: 'draw',
      page: viewer.currentPage,
      points: [point],
      color: state.color,
      lineWidth: 2
    };
  }

  if (state.tool === 'text') {
    const text = window.prompt('Enter text to add to the page:', '');
    if (text && text.trim()) {
      store.add({
        type: 'text',
        page: viewer.currentPage,
        x: point.x,
        y: point.y,
        text: text.trim(),
        color: state.color,
        fontSize: 18
      });
      refreshAnnotations();
      updateControls();
    }
    state.isDrawing = false;
  }
}

function onPointerMove(event) {
  if (!state.isDrawing || !state.draftAnnotation) {
    return;
  }

  const point = viewer.getCanvasPoint(event);

  if (state.draftAnnotation.type === 'highlight') {
    state.draftAnnotation.width = point.x - state.draftAnnotation.x;
    state.draftAnnotation.height = point.y - state.draftAnnotation.y;
  }

  if (state.draftAnnotation.type === 'draw') {
    state.draftAnnotation.points.push(point);
  }

  refreshAnnotations();
}

function onPointerUp() {
  if (!state.isDrawing || !state.draftAnnotation) {
    return;
  }

  if (state.draftAnnotation.type === 'highlight') {
    const normalized = normalizeRect(state.draftAnnotation);
    if (normalized.width > 4 && normalized.height > 4) {
      store.add(normalized);
    }
  }

  if (state.draftAnnotation.type === 'draw') {
    if (state.draftAnnotation.points.length > 1) {
      store.add(state.draftAnnotation);
    }
  }

  state.isDrawing = false;
  state.draftAnnotation = null;
  refreshAnnotations();
  updateControls();
}

function normalizeRect(annotation) {
  let { x, y, width, height } = annotation;
  if (width < 0) {
    x += width;
    width = Math.abs(width);
  }
  if (height < 0) {
    y += height;
    height = Math.abs(height);
  }
  return { ...annotation, x, y, width, height };
}

elements.btnOpen.addEventListener('click', openPdf);
elements.btnSave.addEventListener('click', savePdf);
elements.btnPrev.addEventListener('click', async () => {
  await viewer.previousPage();
  refreshAnnotations();
  updateControls();
});
elements.btnNext.addEventListener('click', async () => {
  await viewer.nextPage();
  refreshAnnotations();
  updateControls();
});
elements.btnUndo.addEventListener('click', () => {
  if (store.undo()) {
    refreshAnnotations();
    updateControls();
  }
});
elements.btnClearPage.addEventListener('click', () => {
  store.clearPage(viewer.currentPage);
  refreshAnnotations();
  updateControls();
  setStatus(`Cleared annotations on page ${viewer.currentPage}`);
});

elements.colorPicker.addEventListener('input', (event) => {
  state.color = event.target.value;
});

elements.toolButtons.forEach((button) => {
  button.addEventListener('click', () => setTool(button.dataset.tool));
});

elements.annotationCanvas.addEventListener('mousedown', onPointerDown);
elements.annotationCanvas.addEventListener('mousemove', onPointerMove);
window.addEventListener('mouseup', onPointerUp);

setTool('select');
updateControls();
setStatus('Ready');
