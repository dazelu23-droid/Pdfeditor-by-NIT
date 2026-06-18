let currentUser = null;

const authScreen = document.getElementById('auth-screen');
const mainApp = document.getElementById('main-app');
const tabSignIn = document.getElementById('tab-signin');
const tabSignUp = document.getElementById('tab-signup');
const authForm = document.getElementById('auth-form');
const signupNameWrap = document.getElementById('signup-name-wrap');
const displayNameInput = document.getElementById('display-name');
const emailInput = document.getElementById('auth-email');
const passwordInput = document.getElementById('auth-password');
const togglePasswordBtn = document.getElementById('toggle-password');
const authError = document.getElementById('auth-error');
const authSubmit = document.getElementById('auth-submit');
const btnSignOut = document.getElementById('btn-sign-out');
const userDisplay = document.getElementById('user-display');

let mode = 'signin';

function formatAuthError(error) {
  const message = error?.message || 'Something went wrong';
  const match = message.match(/Error: (.+)$/);
  return match ? match[1] : message.replace(/^Error invoking remote method '[^']+':\s*/i, '');
}

function showError(message) {
  authError.textContent = message;
  authError.classList.remove('hidden');
}

function clearError() {
  authError.textContent = '';
  authError.classList.add('hidden');
}

function setPasswordVisible(visible) {
  passwordInput.type = visible ? 'text' : 'password';
  togglePasswordBtn.setAttribute('aria-pressed', String(visible));
  togglePasswordBtn.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  togglePasswordBtn.title = visible ? 'Hide password' : 'Show password';
}

function setMode(nextMode) {
  mode = nextMode;
  tabSignIn.classList.toggle('active', mode === 'signin');
  tabSignUp.classList.toggle('active', mode === 'signup');
  signupNameWrap.classList.toggle('hidden', mode === 'signin');
  authSubmit.textContent = mode === 'signin' ? 'Sign In' : 'Create Account';
  passwordInput.autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
  setPasswordVisible(false);
  clearError();
}

function enterApp(user) {
  currentUser = user;
  authScreen.classList.add('hidden');
  mainApp.classList.remove('hidden');
  userDisplay.textContent = user.displayName || user.email;
  window.dispatchEvent(new CustomEvent('app-authenticated', { detail: { user } }));
}

async function tryRestoreSession() {
  try {
    const session = await window.pdfEditor.getSession();
    if (session?.user) {
      enterApp(session.user);
      return true;
    }
  } catch {
    // show login
  }
  return false;
}

tabSignIn.addEventListener('click', () => setMode('signin'));
tabSignUp.addEventListener('click', () => setMode('signup'));

togglePasswordBtn?.addEventListener('click', () => {
  const isVisible = passwordInput.type === 'text';
  setPasswordVisible(!isVisible);
});

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearError();

  const email = emailInput.value.trim();
  const password = passwordInput.value;
  const displayName = displayNameInput.value.trim();

  if (!email || !password) {
    showError('Please enter your email and password.');
    return;
  }

  if (password.length < 6) {
    showError('Password must be at least 6 characters.');
    return;
  }

  authSubmit.disabled = true;
  authSubmit.textContent = mode === 'signin' ? 'Signing in…' : 'Creating account…';

  try {
    const result =
      mode === 'signin'
        ? await window.pdfEditor.signIn(email, password)
        : await window.pdfEditor.signUp(email, password, displayName);

    enterApp(result.user);
  } catch (error) {
    showError(formatAuthError(error));
  } finally {
    authSubmit.disabled = false;
    authSubmit.textContent = mode === 'signin' ? 'Sign In' : 'Create Account';
  }
});

btnSignOut?.addEventListener('click', async () => {
  await window.pdfEditor.signOut();
  currentUser = null;
  mainApp.classList.add('hidden');
  authScreen.classList.remove('hidden');
  authForm.reset();
  setMode('signin');
  setPasswordVisible(false);
});

tryRestoreSession();

export function getCurrentUser() {
  return currentUser;
}
