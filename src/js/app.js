import {
  AnnotationStore,
  PdfViewer,
  drawAnnotations,
  exportAnnotatedPdf
} from './pdfService.js';
import { getCurrentUser } from './auth.js';

const ARTICLES = {
  tips: 'Use Highlight for categorical marks, Text for labels, and Draw for freehand doodles. Everything auto-saves!',
  tutorials: 'Open a PDF from File menu, pick a tool, click on the page, then Save PDF when you are done.',
  about: 'SkyPDF is your cartoon-themed PDF companion for Windows. Original mascots, sunny vibes, zero stress.',
  highlight: 'Select Highlight, drag a rectangle over text, and release. Yellow is the default magic color.',
  draw: 'Select Draw and sketch on the page. Great for circling important bits or adding smiley faces.',
  save: 'Your session auto-saves every few seconds. Use Save PDF to export a new file with edits baked in.',
  privacy: 'All accounts and documents stay on this PC. Cloud sync will arrive in a future update.',
  support: 'Need help? Check Tips & Guides in the article bar, or re-open a recent document from the sidebar.',
  version: 'SkyPDF Editor v1.0.0 — built with Electron, PDF.js, and pdf-lib.'
};

const state = {
  user: null,
  docId: null,
  filePath: null,
  fileName: 'document.pdf',
  tool: 'select',
  color: '#facc15',
  isDrawing: false,
  draftAnnotation: null,
  autoSaveTimer: null,
  isSaving: false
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
  saveIndicator: document.getElementById('save-indicator'),
  emptyState: document.getElementById('empty-state'),
  viewerContainer: document.getElementById('viewer-container'),
  pdfCanvas: document.getElementById('pdf-canvas'),
  annotationCanvas: document.getElementById('annotation-canvas'),
  colorPicker: document.getElementById('color-picker'),
  toolButtons: Array.from(document.querySelectorAll('.tool-btn[data-tool]')),
  recentList: document.getElementById('recent-list'),
  articlePreview: document.getElementById('article-preview')
};

const viewer = new PdfViewer(elements.pdfCanvas, elements.annotationCanvas);
const store = new AnnotationStore();
let appReady = false;

function setStatus(message) {
  if (elements.statusText) {
    elements.statusText.textContent = message;
  }
}

function setSaveIndicator(message, pending = false) {
  if (!elements.saveIndicator) {
    return;
  }
  elements.saveIndicator.textContent = message;
  elements.saveIndicator.classList.toggle('pending', pending);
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
  if (elements.btnSave) elements.btnSave.disabled = !hasDocument;
  if (elements.btnPrev) elements.btnPrev.disabled = !hasDocument || viewer.currentPage <= 1;
  if (elements.btnNext) elements.btnNext.disabled = !hasDocument || viewer.currentPage >= viewer.pageCount;
  if (elements.btnUndo) elements.btnUndo.disabled = store.annotations.length === 0;
  if (elements.btnClearPage) elements.btnClearPage.disabled = !hasDocument;
  if (elements.pageIndicator) {
    elements.pageIndicator.textContent = hasDocument
      ? `${viewer.currentPage} / ${viewer.pageCount}`
      : '0 / 0';
  }
}

function refreshAnnotations() {
  const pageAnnotations = store.forPage(viewer.currentPage);
  drawAnnotations(viewer.annotationContext, pageAnnotations);
  if (state.draftAnnotation) {
    drawAnnotations(viewer.annotationContext, [...pageAnnotations, state.draftAnnotation]);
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

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function scheduleAutoSave() {
  if (!state.user || !viewer.originalBytes) {
    return;
  }
  clearTimeout(state.autoSaveTimer);
  setSaveIndicator('Saving…', true);
  state.autoSaveTimer = setTimeout(() => {
    persistSession(false);
  }, 2500);
}

async function persistSession(showStatus = true) {
  if (!state.user || !viewer.originalBytes || state.isSaving) {
    return;
  }

  state.isSaving = true;
  try {
    const record = await window.pdfEditor.saveDocumentSession(state.user.id, {
      docId: state.docId,
      filePath: state.filePath,
      fileName: state.fileName,
      annotations: store.annotations,
      currentPage: viewer.currentPage,
      pdfBase64: bytesToBase64(viewer.originalBytes)
    });
    state.docId = record.id;
    setSaveIndicator('All changes saved locally ☁️');
    if (showStatus) {
      setStatus('Session saved');
    }
    await refreshRecentList();
  } catch (error) {
    setSaveIndicator('Save failed — retrying soon', true);
    if (showStatus) {
      setStatus(`Auto-save failed: ${error.message}`);
    }
  } finally {
    state.isSaving = false;
  }
}

async function refreshRecentList() {
  if (!state.user || !elements.recentList) {
    return;
  }

  const docs = await window.pdfEditor.listDocuments(state.user.id);
  elements.recentList.innerHTML = '';

  if (docs.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'No saved sessions yet';
    elements.recentList.appendChild(li);
    return;
  }

  docs.slice(0, 8).forEach((doc) => {
    const li = document.createElement('li');
    li.textContent = doc.fileName;
    li.title = doc.filePath || 'Saved session';
    li.addEventListener('click', () => loadSession(doc.id));
    elements.recentList.appendChild(li);
  });
}

async function loadSession(docId) {
  try {
    const session = await window.pdfEditor.loadDocumentSession(state.user.id, docId);
    if (!session?.pdfBase64) {
      setStatus('Could not restore that document');
      return;
    }

    store.reset();
    store.annotations = session.annotations || [];
    state.docId = session.id;
    state.filePath = session.filePath;
    state.fileName = session.fileName || 'document.pdf';

    const pageCount = await viewer.loadFromBase64(session.pdfBase64);
    if (session.currentPage) {
      await viewer.goToPage(session.currentPage);
    }

    elements.emptyState.classList.add('hidden');
    elements.viewerContainer.classList.remove('hidden');
    elements.fileName.textContent = state.fileName;
    refreshAnnotations();
    updateControls();
    setStatus(`Restored ${state.fileName} (${pageCount} pages)`);
    setSaveIndicator('All changes saved locally ☁️');
  } catch (error) {
    setStatus(`Failed to restore: ${error.message}`);
  }
}

async function openPdf() {
  try {
    const result = await window.pdfEditor.openPdf();
    if (!result) {
      return;
    }

    store.reset();
    state.docId = null;
    state.filePath = result.filePath;
    state.fileName = result.filePath.split(/[\\/]/).pop() || 'document.pdf';

    const pageCount = await viewer.loadFromBase64(result.data);
    elements.emptyState.classList.add('hidden');
    elements.viewerContainer.classList.remove('hidden');
    elements.fileName.textContent = state.fileName;
    refreshAnnotations();
    updateControls();
    setStatus(`Opened ${state.fileName} (${pageCount} pages)`);
    scheduleAutoSave();
  } catch (error) {
    setStatus(`Failed to open PDF: ${error.message}`);
  }
}

async function savePdf(forceSaveAs = false) {
  if (!viewer.originalBytes) {
    return;
  }

  try {
    setStatus('Saving PDF...');
    const editedBytes = await exportAnnotatedPdf(viewer.originalBytes, store.annotations);
    const base64 = bytesToBase64(editedBytes);

    let chosenPath = state.filePath;
    if (forceSaveAs || !chosenPath || !chosenPath.toLowerCase().endsWith('.pdf')) {
      const defaultName = state.fileName.replace(/\.pdf$/i, '') + '-edited.pdf';
      chosenPath = await window.pdfEditor.savePdf(defaultName);
      if (!chosenPath) {
        setStatus('Save cancelled');
        return;
      }
    }

    await window.pdfEditor.writePdf(chosenPath, base64);
    viewer.originalBytes = base64ToBytes(base64);
    state.filePath = chosenPath;
    state.fileName = chosenPath.split(/[\\/]/).pop() || state.fileName;
    elements.fileName.textContent = state.fileName;
    setStatus(`Saved ${state.fileName}`);
    await persistSession(false);
  } catch (error) {
    setStatus(`Failed to save PDF: ${error.message}`);
  }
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
    if (text?.trim()) {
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
      scheduleAutoSave();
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
  scheduleAutoSave();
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

function setupDropdowns() {
  document.querySelectorAll('.dropdown').forEach((dropdown) => {
    const toggle = dropdown.querySelector('.dropdown-toggle');
    if (!toggle) {
      return;
    }

    toggle.addEventListener('click', (event) => {
      event.stopPropagation();
      const wasOpen = dropdown.classList.contains('open');
      document.querySelectorAll('.dropdown.open').forEach((d) => d.classList.remove('open'));
      if (!wasOpen) {
        dropdown.classList.add('open');
      }
    });
  });

  document.addEventListener('click', () => {
    document.querySelectorAll('.dropdown.open').forEach((d) => d.classList.remove('open'));
  });
}

function setupNavigation() {
  document.querySelectorAll('[data-action]').forEach((button) => {
    button.addEventListener('click', async () => {
      const action = button.dataset.action;
      document.querySelectorAll('.dropdown.open').forEach((d) => d.classList.remove('open'));

      if (action === 'open') await openPdf();
      if (action === 'save') await savePdf(false);
      if (action === 'save-as') await savePdf(true);
      if (action === 'undo' && store.undo()) {
        refreshAnnotations();
        updateControls();
        scheduleAutoSave();
      }
      if (action === 'clear-page') {
        store.clearPage(viewer.currentPage);
        refreshAnnotations();
        updateControls();
        scheduleAutoSave();
        setStatus(`Cleared page ${viewer.currentPage}`);
      }
      if (action === 'prev-page') {
        await viewer.previousPage();
        refreshAnnotations();
        updateControls();
        scheduleAutoSave();
      }
      if (action === 'next-page') {
        await viewer.nextPage();
        refreshAnnotations();
        updateControls();
        scheduleAutoSave();
      }
      if (action === 'zoom-in') {
        viewer.zoomIn();
        refreshAnnotations();
      }
      if (action === 'zoom-out') {
        viewer.zoomOut();
        refreshAnnotations();
      }
      if (action === 'help-about') showArticle('about');
      if (action === 'help-tips') showArticle('tips');
      if (action === 'help-shortcuts') {
        setStatus('Shortcuts: use toolbar buttons; Ctrl+S coming soon');
      }
    });
  });

  document.querySelectorAll('[data-article]').forEach((button) => {
    button.addEventListener('click', () => showArticle(button.dataset.article));
  });

  document.querySelectorAll('[data-footer]').forEach((button) => {
    button.addEventListener('click', () => showArticle(button.dataset.footer));
  });
}

function showArticle(key) {
  const text = ARTICLES[key] || 'More info coming soon!';
  if (elements.articlePreview) {
    elements.articlePreview.textContent = text;
  }
  setStatus(text);
}

function bindControls() {
  elements.btnOpen?.addEventListener('click', openPdf);
  elements.btnSave?.addEventListener('click', () => savePdf(false));
  elements.btnPrev?.addEventListener('click', async () => {
    await viewer.previousPage();
    refreshAnnotations();
    updateControls();
    scheduleAutoSave();
  });
  elements.btnNext?.addEventListener('click', async () => {
    await viewer.nextPage();
    refreshAnnotations();
    updateControls();
    scheduleAutoSave();
  });
  elements.btnUndo?.addEventListener('click', () => {
    if (store.undo()) {
      refreshAnnotations();
      updateControls();
      scheduleAutoSave();
    }
  });
  elements.btnClearPage?.addEventListener('click', () => {
    store.clearPage(viewer.currentPage);
    refreshAnnotations();
    updateControls();
    scheduleAutoSave();
    setStatus(`Cleared annotations on page ${viewer.currentPage}`);
  });

  elements.colorPicker?.addEventListener('input', (event) => {
    state.color = event.target.value;
  });

  elements.toolButtons.forEach((button) => {
    button.addEventListener('click', () => setTool(button.dataset.tool));
  });

  elements.annotationCanvas.addEventListener('mousedown', onPointerDown);
  elements.annotationCanvas.addEventListener('mousemove', onPointerMove);
  window.addEventListener('mouseup', onPointerUp);

  window.addEventListener('beforeunload', () => {
    if (state.user && viewer.originalBytes) {
      persistSession(false);
    }
  });
}

function initApp(user) {
  if (appReady) {
    return;
  }
  appReady = true;
  state.user = user || getCurrentUser();
  setupDropdowns();
  setupNavigation();
  bindControls();
  setTool('select');
  updateControls();
  setStatus(`Welcome, ${state.user?.displayName || 'friend'}!`);
  refreshRecentList();
}

window.addEventListener('app-authenticated', (event) => {
  initApp(event.detail.user);
});

if (getCurrentUser()) {
  initApp(getCurrentUser());
}
