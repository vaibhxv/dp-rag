import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StoreService } from './store.service.js';

const config = (dir: string) =>
  ({
    get: (key: string, fallback?: string) =>
      key === 'DATA_DIR' ? dir : fallback,
  }) as unknown as ConfigService;

let dir: string;
let store: StoreService | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'store-spec-'));
});
afterEach(() => {
  store?.onModuleDestroy();
  store = undefined;
  rmSync(dir, { recursive: true, force: true });
});

function addDoc(s: StoreService, id: string) {
  return s.insertDocument(
    {
      id,
      filename: `${id}.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 3,
      sha256: `sha-${id}`,
    },
    Buffer.from('pdf'),
  );
}

describe('StoreService archiving', () => {
  it('stores new documents as active', () => {
    store = new StoreService(config(dir));
    expect(addDoc(store, 'a').archivedAt).toBeNull();
    expect(store.archivedIds()).toEqual([]);
  });

  it('archives and restores a document', () => {
    store = new StoreService(config(dir));
    addDoc(store, 'a');
    addDoc(store, 'b');

    store.setArchived('a', true);
    expect(store.getDocument('a')?.archivedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(store.getDocument('b')?.archivedAt).toBeNull();
    expect(store.archivedIds()).toEqual(['a']);
    expect(store.stats().archived).toBe(1);
    // Archiving keeps everything else about the document.
    expect(store.getFile('a')?.toString()).toBe('pdf');

    store.setArchived('a', false);
    expect(store.getDocument('a')?.archivedAt).toBeNull();
    expect(store.archivedIds()).toEqual([]);
    expect(store.stats().archived).toBe(0);
  });

  it('adds the archive column to a database created before archiving existed', () => {
    const old = new DatabaseSync(join(dir, 'knowledge.db'));
    old.exec(`
      CREATE TABLE documents (
        id TEXT PRIMARY KEY, filename TEXT NOT NULL, mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL, sha256 TEXT NOT NULL UNIQUE,
        page_count INTEGER NOT NULL DEFAULT 0, ocr_page_count INTEGER NOT NULL DEFAULT 0,
        ocr_confidence INTEGER, chunk_count INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL,
        progress TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '',
        questions TEXT NOT NULL DEFAULT '[]', uploaded_at TEXT NOT NULL, processed_at TEXT
      );
      INSERT INTO documents (id, filename, mime_type, size_bytes, sha256, status, uploaded_at)
      VALUES ('old', 'old.pdf', 'application/pdf', 1, 'sha-old', 'ready', '2026-01-01T00:00:00.000Z');
    `);
    old.close();

    store = new StoreService(config(dir));
    expect(store.getDocument('old')?.archivedAt).toBeNull();
    store.setArchived('old', true);
    expect(store.archivedIds()).toEqual(['old']);
  });
});
