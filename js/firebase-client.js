import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {
    arrayRemove, arrayUnion, collection, doc, getDocFromServer, getFirestore, onSnapshot,
    orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

let app;
let database;

export function getFirebaseApp() {
    if (!app) {
        for (const key of ['apiKey', 'authDomain', 'projectId', 'appId']) {
            if (!firebaseConfig[key] || firebaseConfig[key].includes('YOUR_')) {
                throw new Error('Firebase is not configured. Fill in js/firebase-config.js.');
            }
        }
        app = initializeApp(firebaseConfig);
    }
    return app;
}

function getDatabase() {
    if (!database) database = getFirestore(getFirebaseApp());
    return database;
}

export async function isAdminUser(user) {
    const snapshot = await getDocFromServer(doc(getDatabase(), 'admins', user.uid));
    return snapshot.exists();
}

export async function saveLead({ name, phone, email, page }) {
    const ref = doc(collection(getDatabase(), 'leads'));
    await setDoc(ref, {
        id: ref.id, name, phone, email, page,
        created_at: serverTimestamp()
    });
}

// ── Admin (admin.html) ──
// "leads" are PDF downloads on chw.co.in (js/pdf-download.js); "enquiries" come from the export page
// (campaign/src/ui/leads.js). Firestore rules let only admins read, update and delete either.

function toIso(value) {
    return value?.toDate ? value.toDate().toISOString() : value || null;
}

function toRecord(snapshot) {
    // Estimate server timestamps so a status change shows at once, before the server confirms it.
    const data = snapshot.data({ serverTimestamps: 'estimate' });
    const activity = Array.isArray(data.activity) ? data.activity : [];
    return {
        ...data,
        id: snapshot.id,
        created_at: toIso(data.created_at),
        status_at: toIso(data.status_at),
        activity: activity.map((entry, index) => ({ ...entry, at: toIso(entry.at), index })),
        // The stored entries: arrayRemove only removes an exact match, timestamp included.
        activityRaw: activity
    };
}

// Live list of "leads" or "enquiries", newest first. Returns the function that stops listening.
export function watchRecords(name, onData, onError) {
    const records = query(collection(getDatabase(), name), orderBy('created_at', 'desc'));
    return onSnapshot(records, snapshot => onData(snapshot.docs.map(toRecord)), onError);
}

async function inBatches(name, ids, write) {
    const db = getDatabase();
    for (let i = 0; i < ids.length; i += 400) {
        const batch = writeBatch(db);
        ids.slice(i, i + 400).forEach(id => write(batch, doc(db, name, id), id));
        await batch.commit();
    }
}

// Follow-up status (new, contacted, quoted, won, lost), logged in the record's activity.
// Returns the logged entry so undoStatus can take it back out.
export async function setStatus(name, ids, status, by) {
    const entry = { type: 'status', status, by, at: Timestamp.now() };
    await inBatches(name, ids, (batch, ref) => batch.update(ref, {
        status, status_at: serverTimestamp(), status_by: by, activity: arrayUnion(entry)
    }));
    return entry;
}

// previous: { [id]: status before the change }
export async function undoStatus(name, previous, entry) {
    await inBatches(name, Object.keys(previous), (batch, ref, id) => batch.update(ref, {
        status: previous[id], activity: arrayRemove(entry)
    }));
}

export async function addNote(name, id, text, by) {
    await updateDoc(doc(getDatabase(), name, id), {
        activity: arrayUnion({ type: 'note', text, by, at: Timestamp.now() })
    });
}

export async function removeActivity(name, id, storedEntry) {
    await updateDoc(doc(getDatabase(), name, id), { activity: arrayRemove(storedEntry) });
}

export async function deleteRecords(name, ids) {
    await inBatches(name, ids, (batch, ref) => batch.delete(ref));
}
