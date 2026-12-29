import { initializeApp, getApps, getApp } from "firebase/app";
import { 
  getAuth, 
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  setPersistence,
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  sendPasswordResetEmail, 
  signOut as fbSignOut, 
  onAuthStateChanged, 
  updateProfile,
  User 
} from "firebase/auth";
import {
  getDatabase,
  ref,
  set,
  get,
  onValue,
  push,
  update,
  remove,
  child,
  Database
} from "firebase/database";

export const firebaseConfig = {
  apiKey: "AIzaSyABxbxhkujqHg0MXxJzk00ftfBOX7anKLM",
  authDomain: "ncertify-neet-master-tests.firebaseapp.com",
  databaseURL: "https://ncertify-neet-master-tests-default-rtdb.firebaseio.com",
  projectId: "ncertify-neet-master-tests",
  storageBucket: "ncertify-neet-master-tests.firebasestorage.app",
  messagingSenderId: "922447526824",
  appId: "1:922447526824:web:f6c2d00bd590241f2c3b9d",
  measurementId: "G-ME8LBD185V"
};

// Admin email list specified by user
export const ADMIN_EMAILS = [
  "fdar77551@gmail.com",
  "shahzaibhusain6@gmail.com"
].map(e => e.toLowerCase().trim());

// Designated admin master passwords
export const ADMIN_REQUIRED_PASSWORDS: Record<string, string> = {
  "fdar77551@gmail.com": "FAISAL6005",
  "shahzaibhusain6@gmail.com": "Mansoori"
};

export function getAdminRequiredPassword(emailOrUser?: any): string | null {
  if (!emailOrUser) return null;
  const rawEmail = typeof emailOrUser === 'string'
    ? emailOrUser
    : (typeof emailOrUser === 'object' && emailOrUser !== null && typeof emailOrUser.email === 'string')
      ? emailOrUser.email
      : null;
  if (!rawEmail) return null;
  const clean = rawEmail.toLowerCase().trim();
  return ADMIN_REQUIRED_PASSWORDS[clean] || null;
}

// Initialize Firebase App
export const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// Initialize Auth with multi-tiered resilience (IndexedDB -> LocalStorage -> SessionStorage -> Memory)
function initializeResilientAuth(firebaseApp: any) {
  try {
    return initializeAuth(firebaseApp, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, inMemoryPersistence]
    });
  } catch (initErr) {
    try {
      return getAuth(firebaseApp);
    } catch (fallbackErr) {
      console.warn("Auth initialization notice:", fallbackErr);
      return getAuth(firebaseApp);
    }
  }
}

export const auth = initializeResilientAuth(app);
export const rtdb: Database = getDatabase(app);

/**
 * Robust sign in wrapper that automatically recovers if IndexedDB is in a closing or corrupted state
 */
export async function safeSignIn(email: string, pass: string) {
  try {
    return await signInWithEmailAndPassword(auth, email, pass);
  } catch (err: any) {
    const msg = (err?.message || '').toLowerCase();
    if (msg.includes('database is closing') || msg.includes('closing') || msg.includes('indexeddb') || msg.includes('invalidstateerror')) {
      console.warn('Recovering from IndexedDB closing state with browserLocalPersistence fallback...');
      try {
        await setPersistence(auth, browserLocalPersistence);
        return await signInWithEmailAndPassword(auth, email, pass);
      } catch (retryErr) {
        try {
          await setPersistence(auth, inMemoryPersistence);
          return await signInWithEmailAndPassword(auth, email, pass);
        } catch (memErr) {
          throw err;
        }
      }
    }
    throw err;
  }
}

/**
 * Robust account creation wrapper that automatically recovers if IndexedDB is closing
 */
export async function safeCreateUser(email: string, pass: string) {
  try {
    return await createUserWithEmailAndPassword(auth, email, pass);
  } catch (err: any) {
    const msg = (err?.message || '').toLowerCase();
    if (msg.includes('database is closing') || msg.includes('closing') || msg.includes('indexeddb') || msg.includes('invalidstateerror')) {
      console.warn('Recovering from IndexedDB closing state during user creation...');
      try {
        await setPersistence(auth, browserLocalPersistence);
        return await createUserWithEmailAndPassword(auth, email, pass);
      } catch (retryErr) {
        try {
          await setPersistence(auth, inMemoryPersistence);
          return await createUserWithEmailAndPassword(auth, email, pass);
        } catch (memErr) {
          throw err;
        }
      }
    }
    throw err;
  }
}

export function isUserAdmin(emailOrUser?: any): boolean {
  if (!emailOrUser) return false;
  const rawEmail = typeof emailOrUser === 'string'
    ? emailOrUser
    : (typeof emailOrUser === 'object' && emailOrUser !== null && typeof emailOrUser.email === 'string')
      ? emailOrUser.email
      : null;
  if (!rawEmail) return false;
  return ADMIN_EMAILS.includes(rawEmail.toLowerCase().trim());
}

export function getAdminRequestHeaders(extraHeaders?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extraHeaders || {}) };
  try {
    let email = auth?.currentUser?.email || '';
    if (!email && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('neetmbbs_current_user_v2') || localStorage.getItem('neetmbbs_current_user');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.email === 'string') {
          email = parsed.email;
        }
      }
    }
    if (email && email.trim()) {
      headers['x-user-email'] = email.trim().toLowerCase();
    }
  } catch {}
  return headers;
}

export {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  fbSignOut,
  onAuthStateChanged,
  updateProfile,
  type User,
  getDatabase,
  ref,
  set,
  get,
  onValue,
  push,
  update,
  remove,
  child
};


