import { initializeApp, getApps, getApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyAgK09pmx9Z_uI0KKni0ZHmpzlTZLjfw3w',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'elderlycare-uk.firebaseapp.com',
  databaseURL:
    process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ||
    'https://elderlycare-uk-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'elderlycare-uk',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'elderlycare-uk.firebasestorage.app',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '1067410044893',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:1067410044893:web:e2153f360f119e3e9be834',
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const db = getDatabase(app);
export const auth = getAuth(app);

export function formatFirebaseError(err) {
  const raw = err?.code || err?.message || String(err || '');
  if (raw.includes('PERMISSION_DENIED') || raw.includes('permission_denied') || raw.includes('Permission denied')) {
    return 'Access to the database was blocked by security rules. Please refresh the page, verify your details are complete, or contact Support Chat for immediate assistance.';
  }
  if (raw.includes('auth/api-key-not-valid') || raw.includes('auth/invalid-api-key')) {
    return 'Authentication service configuration is refreshing. Please reload the page and try again.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An applicant portal account already exists for this email. Please switch to Sign In using this email address.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Please choose a stronger password with at least 6 characters.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many attempts detected. Please wait a moment before trying again.';
  }
  return raw || 'Something went wrong. Please try again.';
}
