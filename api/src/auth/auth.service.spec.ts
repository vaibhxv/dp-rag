import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StoreService } from '../store/store.service.js';
import { AuthService } from './auth.service.js';

const config = (dir: string) =>
  ({
    get: (key: string, fallback?: string) => (key === 'DATA_DIR' ? dir : fallback),
  }) as unknown as ConfigService;

let dir: string;
let store: StoreService;
let auth: AuthService;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'auth-spec-'));
  store = new StoreService(config(dir));
  auth = new AuthService(store);
});
afterEach(() => {
  store.onModuleDestroy();
  rmSync(dir, { recursive: true, force: true });
});

const admin = () =>
  auth.createUser({ username: 'Root', name: 'Root', role: 'admin', password: 'correct horse' });

describe('AuthService', () => {
  it('logs in with the right password and resolves the session token', async () => {
    const created = await admin();
    expect(created.username).toBe('root');
    const { token, user } = await auth.login(' ROOT ', 'correct horse', '1.1.1.1');
    expect(user.role).toBe('admin');
    expect(auth.userForToken(token)?.user.id).toBe(created.id);
    auth.logout(token);
    expect(auth.userForToken(token)).toBeNull();
  });

  it('rejects wrong passwords and unknown users the same way', async () => {
    await admin();
    await expect(auth.login('root', 'nope nope nope', 'ip')).rejects.toThrow('Wrong username or password');
    await expect(auth.login('ghost', 'whatever123', 'ip')).rejects.toThrow('Wrong username or password');
  });

  it('locks out after 5 failures from one IP, but not other IPs', async () => {
    await admin();
    for (let i = 0; i < 5; i++) await expect(auth.login('root', 'bad password', 'a')).rejects.toThrow();
    await expect(auth.login('root', 'correct horse', 'a')).rejects.toThrow('Too many failed attempts');
    await expect(auth.login('root', 'correct horse', 'b')).resolves.toBeTruthy();
  });

  it('enforces username and password rules', async () => {
    await expect(
      auth.createUser({ username: 'x', name: 'X', role: 'officer', password: 'long enough pw' }),
    ).rejects.toThrow('Username');
    await expect(
      auth.createUser({ username: 'officer1', name: 'O', role: 'officer', password: 'short' }),
    ).rejects.toThrow('at least 10');
    await admin();
    await expect(admin()).rejects.toThrow('already taken');
    const email = await auth.createUser({ username: 'Admin@Admin.com', name: 'A', role: 'admin', password: 'long enough pw' });
    expect(email.username).toBe('admin@admin.com');
  });

  it('disabling a user ends their sessions and blocks login', async () => {
    const a = await admin();
    const o = await auth.createUser({ username: 'officer1', name: 'O', role: 'officer', password: 'officer pass' });
    const { token } = await auth.login('officer1', 'officer pass', 'ip');
    await auth.updateUser(a.id, o.id, { disabled: true });
    expect(auth.userForToken(token)).toBeNull();
    await expect(auth.login('officer1', 'officer pass', 'ip')).rejects.toThrow();
  });

  it('never leaves the system without an active admin', async () => {
    const a = await admin();
    await expect(auth.updateUser(a.id, a.id, { role: 'officer' })).rejects.toThrow('your own');
    expect(() => auth.deleteUser(a.id, a.id)).toThrow('your own');
    const b = await auth.createUser({ username: 'second', name: 'B', role: 'admin', password: 'second pass' });
    await auth.updateUser(b.id, a.id, { role: 'officer' });
    await expect(auth.updateUser(a.id, b.id, { disabled: true })).rejects.toThrow('at least one active admin');
  });

  it('password reset signs the user out everywhere', async () => {
    const a = await admin();
    const { token } = await auth.login('root', 'correct horse', 'ip');
    await auth.updateUser(a.id, a.id, { password: 'a brand new pw' });
    expect(auth.userForToken(token)).toBeNull();
    await expect(auth.login('root', 'a brand new pw', 'ip')).resolves.toBeTruthy();
  });
});
