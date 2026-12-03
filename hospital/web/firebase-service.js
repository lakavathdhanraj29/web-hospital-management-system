import { initializeApp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-analytics.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  getDoc
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

// User-provided Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCbmCvYSb4SeQxayVobp5bEfWN2dQGs62E",
  authDomain: "hospital-management-syst-2af8d.firebaseapp.com",
  projectId: "hospital-management-syst-2af8d",
  storageBucket: "hospital-management-syst-2af8d.firebasestorage.app",
  messagingSenderId: "278944144838",
  appId: "1:278944144838:web:8eabac860186fcc45de6c7",
  measurementId: "G-2JM2PFFW24"
};

const COLLECTIONS = {
  patients: "hms_patients",
  doctors: "hms_doctors",
  appointments: "hms_appointments",
  records: "hms_records",
  bills: "hms_bills"
};

let app = null;
let analytics = null;
let db = null;

const statusState = {
  initialized: false,
  connected: false,
  syncing: false,
  projectId: firebaseConfig.projectId,
  lastSyncedAt: null,
  error: null
};

const listeners = new Set();

function notify() {
  listeners.forEach((fn) => {
    try { fn({ ...statusState }); } catch (_) {}
  });
}

function setError(err) {
  const msg = err?.message || String(err);
  statusState.connected = false;
  statusState.syncing = false;
  if (msg.includes("permission-denied") || msg.includes("Missing or insufficient permissions")) {
    statusState.error = "Firestore security rules blocked access (update rules in Firebase Console to allow read/write).";
  } else if (msg.includes("NOT_FOUND") || msg.includes("does not exist")) {
    statusState.error = "Firestore database not created yet in Firebase Console for " + firebaseConfig.projectId + ".";
  } else {
    statusState.error = msg;
  }
  notify();
}

function init() {
  try {
    app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    try {
      analytics = getAnalytics(app);
    } catch (_) {
      // Analytics is optional in restricted/offline contexts
    }
    statusState.initialized = true;
    notify();
  } catch (err) {
    setError(err);
  }
}

async function testConnection() {
  if (!db) init();
  statusState.syncing = true;
  statusState.error = null;
  notify();
  try {
    await getDoc(doc(db, "hms_meta", "latest"));
    statusState.connected = true;
    statusState.syncing = false;
    notify();
    return { ...statusState };
  } catch (err) {
    setError(err);
    throw err;
  }
}

async function syncEntity(kind, id, data) {
  if (!db) init();
  const colName = COLLECTIONS[kind];
  if (!colName || !id) return;
  statusState.syncing = true;
  statusState.error = null;
  notify();
  try {
    await setDoc(doc(db, colName, id), {
      ...data,
      _syncedAt: new Date().toISOString()
    });
    statusState.connected = true;
    statusState.syncing = false;
    statusState.lastSyncedAt = new Date().toLocaleTimeString();
    notify();
  } catch (err) {
    setError(err);
    throw err;
  }
}

async function deleteEntity(kind, id) {
  if (!db) init();
  const colName = COLLECTIONS[kind];
  if (!colName || !id) return;
  statusState.syncing = true;
  statusState.error = null;
  notify();
  try {
    await deleteDoc(doc(db, colName, id));
    statusState.connected = true;
    statusState.syncing = false;
    statusState.lastSyncedAt = new Date().toLocaleTimeString();
    notify();
  } catch (err) {
    setError(err);
    throw err;
  }
}

async function pushAllSnapshot(snapshot) {
  if (!db) init();
  statusState.syncing = true;
  statusState.error = null;
  notify();
  try {
    const writes = [];
    for (const [kind, colName] of Object.entries(COLLECTIONS)) {
      const items = snapshot[kind] || [];
      for (const item of items) {
        if (item?.id) {
          writes.push(setDoc(doc(db, colName, item.id), {
            ...item,
            _syncedAt: new Date().toISOString()
          }));
        }
      }
    }
    const nowIso = new Date().toISOString();
    writes.push(setDoc(doc(db, "hms_meta", "latest"), {
      projectId: firebaseConfig.projectId,
      lastSyncedAt: nowIso,
      counts: {
        patients: (snapshot.patients || []).length,
        doctors: (snapshot.doctors || []).length,
        appointments: (snapshot.appointments || []).length,
        records: (snapshot.records || []).length,
        bills: (snapshot.bills || []).length
      }
    }));

    await Promise.all(writes);
    statusState.connected = true;
    statusState.syncing = false;
    statusState.lastSyncedAt = new Date().toLocaleTimeString();
    notify();
    return { ...statusState };
  } catch (err) {
    setError(err);
    throw err;
  }
}

async function pullAllSnapshot() {
  if (!db) init();
  statusState.syncing = true;
  statusState.error = null;
  notify();
  try {
    const result = { lastSavedAt: new Date().toISOString().slice(0, 19).replace("T", " ") };
    for (const [kind, colName] of Object.entries(COLLECTIONS)) {
      const snap = await getDocs(collection(db, colName));
      result[kind] = snap.docs.map((d) => {
        const data = d.data();
        delete data._syncedAt;
        return data;
      });
    }
    statusState.connected = true;
    statusState.syncing = false;
    statusState.lastSyncedAt = new Date().toLocaleTimeString();
    notify();
    return result;
  } catch (err) {
    setError(err);
    throw err;
  }
}

init();

window.FirebaseHMS = {
  config: firebaseConfig,
  collections: COLLECTIONS,
  getStatus: () => ({ ...statusState }),
  onStatusChange: (fn) => {
    listeners.add(fn);
    fn({ ...statusState });
    return () => listeners.delete(fn);
  },
  testConnection,
  syncEntity,
  deleteEntity,
  pushAllSnapshot,
  pullAllSnapshot
};

window.dispatchEvent(new CustomEvent("firebase-hms-ready"));
