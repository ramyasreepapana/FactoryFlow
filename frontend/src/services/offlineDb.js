import { openDB } from 'idb';

const DB_NAME = 'factoryflow_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'pending_orders';

export async function getDb() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'clientSubmissionId' });
      }
    },
  });
}

export async function saveOfflineOrder(order) {
  const db = await getDb();
  await db.put(STORE_NAME, {
    ...order,
    savedAt: new Date().toISOString(),
    syncStatus: 'PENDING',
  });
}

export async function getOfflineOrders() {
  const db = await getDb();
  return db.getAll(STORE_NAME);
}

export async function deleteOfflineOrder(clientSubmissionId) {
  const db = await getDb();
  await db.delete(STORE_NAME, clientSubmissionId);
}

export async function clearOfflineOrders() {
  const db = await getDb();
  await db.clear(STORE_NAME);
}
