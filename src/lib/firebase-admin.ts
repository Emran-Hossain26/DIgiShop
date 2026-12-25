import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps, getApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function readFirebaseProjectId(): string | undefined {
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const candidates = [
      path.resolve(here, '../../firebase-applet-config.json'),
      path.resolve(here, 'firebase-applet-config.json'),
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
    ];
    for (const file of candidates) {
      try {
        if (fs.existsSync(file)) {
          const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as { projectId?: string };
          if (parsed.projectId) return parsed.projectId;
        }
      } catch {
        // try next location
      }
    }
  } catch {
    // ignore and fall back to env vars
  }
  return process.env['FIREBASE_PROJECT_ID'] || process.env['GOOGLE_CLOUD_PROJECT'];
}

const projectId =
  process.env['FIREBASE_PROJECT_ID'] ||
  process.env['VITE_FIREBASE_PROJECT_ID'] ||
  readFirebaseProjectId();

const clientEmail = process.env['FIREBASE_CLIENT_EMAIL'];
const privateKey = process.env['FIREBASE_PRIVATE_KEY']?.replace(/\\n/g, '\n');

const adminApp = getApps().length
  ? getApp()
  : clientEmail && privateKey && projectId
    ? initializeApp({
        projectId,
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
      })
    : initializeApp({ projectId });

export const adminAuth = getAuth(adminApp);
