// SPDX-License-Identifier: AGPL-3.0-only
// A tiny JSON-file store for the reminder log. One file, atomic writes.
// Swap for Postgres/SQLite when you outgrow it: the interface is four methods.

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export async function openStore(dir) {
  await mkdir(dir, { recursive: true });
  const file = join(dir, 'reminders.json');
  let items = [];
  try { items = JSON.parse(await readFile(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  let chain = Promise.resolve();
  const persist = () => (chain = chain.then(async () => {
    const tmp = file + '.' + process.pid + '.tmp';
    await writeFile(tmp, JSON.stringify(items, null, 2));
    await rename(tmp, file);
  }));

  return {
    list: () => [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    async add(entry) {
      const now = new Date().toISOString();
      const item = { id: randomUUID(), status: 'queued', createdAt: now, updatedAt: now, history: [], ...entry };
      items.push(item);
      await persist();
      return item;
    },
    async update(id, patch) {
      const item = items.find((x) => x.id === id);
      if (!item) return null;
      const now = new Date().toISOString();
      if (patch.status && patch.status !== item.status) item.history.push({ status: patch.status, at: now });
      Object.assign(item, patch, { updatedAt: now });
      await persist();
      return item;
    },
    findByMessageId: (wamid) => items.find((x) => x.messageId === wamid) ?? null,
  };
}
