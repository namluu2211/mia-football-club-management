import type { FirebaseApp } from 'firebase/app';
import type { Database } from 'firebase/database';
import { firebaseConfig } from '../config/firebase.config';

export type FirebaseDatabaseApi = typeof import('firebase/database');

/**
 * Single place that creates the Realtime Database for the app.
 *
 * The SDK keys a Database by (app, URL). Calling getDatabase(app) in one service and
 * getDatabase(app, url) in another throws
 *   "FIREBASE FATAL ERROR: Database initialized multiple times"
 * for whichever runs second. Every service must obtain its Database through this helper
 * so they all share one instance.
 *
 * The SDK itself (~130 KB) is imported on demand to keep it out of the initial bundle.
 * Failures are never cached, so a transient error does not break later calls.
 */
const instances = new WeakMap<FirebaseApp, Database>();

export async function getRealtimeDatabase(app: FirebaseApp): Promise<{ api: FirebaseDatabaseApi; db: Database }> {
  const api = await import('firebase/database');
  let db = instances.get(app);
  if (!db) {
    try {
      db = api.getDatabase(app, firebaseConfig.databaseURL);
    } catch (err) {
      // Some environments (e.g. emulators) reject an explicit URL; fall back to the app's default.
      console.warn('[FirebaseDatabase] getDatabase(app, url) failed, retrying without URL:', err);
      db = api.getDatabase(app);
    }
    instances.set(app, db);
  }
  return { api, db };
}
