const fs = require('fs/promises');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

class StorageService {
  constructor(dataDir) {
    this.dataDir = dataDir;
  }

  userDir(userId) {
    return path.join(this.dataDir, 'users', userId);
  }

  docsDir(userId) {
    return path.join(this.userDir(userId), 'docs');
  }

  libraryPath(userId) {
    return path.join(this.userDir(userId), 'library.json');
  }

  docPath(userId, docId) {
    return path.join(this.docsDir(userId), `${docId}.json`);
  }

  async readJson(filePath, fallback) {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  async writeJson(filePath, data) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
  }

  async saveDocumentSession(userId, payload) {
    const { docId, filePath, fileName, annotations, currentPage, pdfBase64 } = payload;
    const id = docId || uuidv4();
    const now = new Date().toISOString();

    const record = {
      id,
      filePath: filePath || null,
      fileName: fileName || 'document.pdf',
      annotations: annotations || [],
      currentPage: currentPage || 1,
      pdfBase64: pdfBase64 || null,
      updatedAt: now
    };

    await this.writeJson(this.docPath(userId, id), record);

    const library = await this.readJson(this.libraryPath(userId), { documents: [] });
    const existing = library.documents.find((d) => d.id === id);
    const summary = {
      id,
      fileName: record.fileName,
      filePath: record.filePath,
      updatedAt: now
    };

    if (existing) {
      Object.assign(existing, summary);
    } else {
      library.documents.unshift(summary);
    }

    library.documents.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    await this.writeJson(this.libraryPath(userId), library);

    return record;
  }

  async loadDocumentSession(userId, docId) {
    return this.readJson(this.docPath(userId, docId), null);
  }

  async listDocuments(userId) {
    const library = await this.readJson(this.libraryPath(userId), { documents: [] });
    return library.documents;
  }

  async deleteDocument(userId, docId) {
    try {
      await fs.unlink(this.docPath(userId, docId));
    } catch {
      // ignore missing file
    }

    const library = await this.readJson(this.libraryPath(userId), { documents: [] });
    library.documents = library.documents.filter((d) => d.id !== docId);
    await this.writeJson(this.libraryPath(userId), library);
    return true;
  }
}

module.exports = { StorageService };
