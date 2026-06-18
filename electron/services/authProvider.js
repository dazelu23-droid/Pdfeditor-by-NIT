const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs/promises');
const path = require('path');

const SALT_ROUNDS = 10;
const SESSION_DAYS = 30;

function normalizeCredentials(emailOrPayload, password, displayName) {
  if (emailOrPayload && typeof emailOrPayload === 'object' && !Array.isArray(emailOrPayload)) {
    return {
      email: String(emailOrPayload.email ?? '').trim(),
      password: String(emailOrPayload.password ?? ''),
      displayName: String(emailOrPayload.displayName ?? '').trim()
    };
  }

  return {
    email: String(emailOrPayload ?? '').trim(),
    password: String(password ?? ''),
    displayName: String(displayName ?? '').trim()
  };
}

class AuthProvider {
  async signUp(_email, _password, _displayName) {
    throw new Error('Not implemented');
  }

  async signIn(_email, _password) {
    throw new Error('Not implemented');
  }

  async signOut() {
    throw new Error('Not implemented');
  }

  async getSession() {
    throw new Error('Not implemented');
  }

  getProviderType() {
    return 'unknown';
  }
}

class LocalAuthProvider extends AuthProvider {
  constructor(dataDir) {
    super();
    this.dataDir = dataDir;
    this.usersPath = path.join(dataDir, 'users.json');
    this.sessionsPath = path.join(dataDir, 'sessions.json');
  }

  getProviderType() {
    return 'local';
  }

  async ensureDataDir() {
    await fs.mkdir(this.dataDir, { recursive: true });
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
    await this.ensureDataDir();
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
  }

  async initializeStore() {
    await this.ensureDataDir();
    const users = await this.readJson(this.usersPath, null);
    if (!users) {
      await this.writeJson(this.usersPath, { users: [] });
    }
    const sessions = await this.readJson(this.sessionsPath, null);
    if (!sessions) {
      await this.writeJson(this.sessionsPath, { session: null });
    }
  }

  async signUp(emailOrPayload, password, displayName) {
    await this.ensureDataDir();
    const { email, password: rawPassword, displayName: rawDisplayName } = normalizeCredentials(
      emailOrPayload,
      password,
      displayName
    );
    const normalizedEmail = email.toLowerCase();

    if (!normalizedEmail || !rawPassword || rawPassword.length < 6) {
      throw new Error('Email and password (6+ chars) are required');
    }

    const store = await this.readJson(this.usersPath, { users: [] });
    if (store.users.some((u) => u.email === normalizedEmail)) {
      throw new Error('An account with this email already exists');
    }

    const user = {
      id: uuidv4(),
      email: normalizedEmail,
      passwordHash: await bcrypt.hash(rawPassword, SALT_ROUNDS),
      displayName: rawDisplayName || normalizedEmail.split('@')[0],
      createdAt: new Date().toISOString()
    };

    store.users.push(user);
    await this.writeJson(this.usersPath, store);

    const session = await this.createSession(user);
    return { user: this.sanitizeUser(user), session };
  }

  async signIn(emailOrPayload, password) {
    const { email, password: rawPassword } = normalizeCredentials(emailOrPayload, password);
    const normalizedEmail = email.toLowerCase();
    const store = await this.readJson(this.usersPath, { users: [] });
    const user = store.users.find((u) => u.email === normalizedEmail);

    if (!user) {
      throw new Error('Invalid email or password');
    }

    const valid = await bcrypt.compare(rawPassword, user.passwordHash);
    if (!valid) {
      throw new Error('Invalid email or password');
    }

    const session = await this.createSession(user);
    return { user: this.sanitizeUser(user), session };
  }

  async signOut() {
    await this.writeJson(this.sessionsPath, { session: null });
    return true;
  }

  async getSession() {
    const data = await this.readJson(this.sessionsPath, { session: null });
    if (!data.session) {
      return null;
    }

    if (new Date(data.session.expiresAt) < new Date()) {
      await this.signOut();
      return null;
    }

    const store = await this.readJson(this.usersPath, { users: [] });
    const user = store.users.find((u) => u.id === data.session.userId);
    if (!user) {
      await this.signOut();
      return null;
    }

    return { user: this.sanitizeUser(user), session: data.session };
  }

  async createSession(user) {
    const session = {
      token: uuidv4(),
      userId: user.id,
      expiresAt: new Date(Date.now() + SESSION_DAYS * 86400000).toISOString()
    };
    await this.writeJson(this.sessionsPath, { session });
    return session;
  }

  sanitizeUser(user) {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      createdAt: user.createdAt
    };
  }
}

class CloudAuthProvider extends AuthProvider {
  getProviderType() {
    return 'cloud';
  }

  async signUp() {
    throw new Error('Cloud auth is not configured yet. Set AUTH_PROVIDER=cloud when ready.');
  }

  async signIn() {
    throw new Error('Cloud auth is not configured yet. Set AUTH_PROVIDER=cloud when ready.');
  }

  async signOut() {
    return true;
  }

  async getSession() {
    return null;
  }
}

function createAuthProvider(dataDir) {
  const providerType = process.env.AUTH_PROVIDER || 'local';
  if (providerType === 'cloud') {
    return new CloudAuthProvider();
  }
  return new LocalAuthProvider(dataDir);
}

module.exports = { AuthProvider, LocalAuthProvider, CloudAuthProvider, createAuthProvider };
