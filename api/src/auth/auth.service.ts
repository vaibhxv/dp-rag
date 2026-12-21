import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { StoreService } from '../store/store.service.js';
import {
  DUMMY_HASH,
  hashPassword,
  passwordProblem,
  verifyPassword,
} from './password.js';

export type Role = 'admin' | 'officer';
export const ROLES: Role[] = ['admin', 'officer'];

export interface User {
  id: string;
  username: string;
  name: string;
  role: Role;
  disabled: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

/** How long a session lasts without use, and at most. */
const IDLE_MS = 12 * 3600_000;
const ABSOLUTE_MS = 7 * 24 * 3600_000;

/** Failed logins: this many in the window locks that key for the window. */
const MAX_FAILS_PER_IP_USER = 5;
const MAX_FAILS_PER_USER = 20;
const FAIL_WINDOW_MS = 15 * 60_000;

/** Plain usernames or email addresses, lowercase. */
const USERNAME_RE = /^[a-z0-9][a-z0-9._@+-]{2,63}$/;

type Row = Record<string, string | number | null>;

const toUser = (r: Row): User => ({
  id: String(r.id),
  username: String(r.username),
  name: String(r.name),
  role: r.role as Role,
  disabled: Boolean(r.disabled),
  createdAt: String(r.created_at),
  lastLoginAt: (r.last_login_at as string | null) ?? null,
});

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * Users, passwords and sessions, in the same SQLite file as the documents.
 *
 * Sessions are opaque random tokens in an HttpOnly cookie; only their SHA-256
 * is stored, so a copy of the database doesn't hand out live sessions.
 */
@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private readonly db: DatabaseSync;
  private readonly fails = new Map<string, number[]>();

  constructor(store: StoreService) {
    this.db = store.connection;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('admin', 'officer')),
        password_hash TEXT NOT NULL,
        disabled INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        last_login_at TEXT
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
    `);
  }

  /** First boot: creates the admin named in ADMIN_USERNAME / ADMIN_PASSWORD if there are no users. */
  async onModuleInit() {
    const count = (
      this.db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }
    ).n;
    if (count > 0) return;
    const username = process.env.ADMIN_USERNAME?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!username || !password) {
      this.logger.warn(
        'No users yet. Set ADMIN_USERNAME and ADMIN_PASSWORD in .env and restart to create the first admin.',
      );
      return;
    }
    await this.createUser({
      username,
      name: process.env.ADMIN_NAME?.trim() || 'Administrator',
      role: 'admin',
      password,
    });
    this.logger.log(`Created first admin "${username}"`);
  }

  /* ---------------------------- sessions ---------------------------- */

  async login(
    usernameRaw: string,
    password: string,
    ip: string,
  ): Promise<{ user: User; token: string; expiresAt: number }> {
    const username = usernameRaw.trim().toLowerCase();
    const keys = [`ipu:${ip}:${username}`, `u:${username}`];
    if (
      this.recentFails(keys[0]) >= MAX_FAILS_PER_IP_USER ||
      this.recentFails(keys[1]) >= MAX_FAILS_PER_USER
    ) {
      throw new HttpException(
        'Too many failed attempts. Try again in 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const row = this.db
      .prepare('SELECT * FROM users WHERE username = ?')
      .get(username) as Row | undefined;
    const ok = await verifyPassword(
      password,
      (row?.password_hash as string | undefined) ?? DUMMY_HASH,
    );
    if (!row || !ok || row.disabled) {
      for (const k of keys) this.recordFail(k);
      throw new UnauthorizedException('Wrong username or password');
    }
    for (const k of keys) this.fails.delete(k);

    this.db
      .prepare('UPDATE users SET last_login_at = ? WHERE id = ?')
      .run(new Date().toISOString(), row.id);
    return { user: toUser(row), ...this.startSession(String(row.id)) };
  }

  /** A new session for a user; returns the raw token (only its hash is kept). */
  startSession(userId: string): { token: string; expiresAt: number } {
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    const expiresAt = now + IDLE_MS;
    this.db
      .prepare(
        'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
      )
      .run(sha256(token), userId, now, expiresAt);
    this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
    return { token, expiresAt };
  }

  /**
   * The user behind a session token, or null. Slides the idle expiry forward
   * (at most once a minute), capped at ABSOLUTE_MS after login.
   */
  userForToken(token: string): { user: User; expiresAt: number } | null {
    const hash = sha256(token);
    const row = this.db
      .prepare(
        `SELECT u.*, s.created_at AS s_created, s.expires_at AS s_expires
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`,
      )
      .get(hash) as Row | undefined;
    const now = Date.now();
    if (!row || Number(row.s_expires) < now || row.disabled) {
      if (row) this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash);
      return null;
    }
    let expiresAt = Number(row.s_expires);
    const next = Math.min(now + IDLE_MS, Number(row.s_created) + ABSOLUTE_MS);
    if (next - expiresAt > 60_000) {
      expiresAt = next;
      this.db
        .prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?')
        .run(expiresAt, hash);
    }
    return { user: toUser(row), expiresAt };
  }

  logout(token: string) {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  }

  private recentFails(key: string) {
    const cutoff = Date.now() - FAIL_WINDOW_MS;
    const list = (this.fails.get(key) ?? []).filter((t) => t > cutoff);
    if (list.length) this.fails.set(key, list);
    else this.fails.delete(key);
    return list.length;
  }

  private recordFail(key: string) {
    this.recentFails(key);
    this.fails.set(key, [...(this.fails.get(key) ?? []), Date.now()]);
  }

  /* ------------------------------ users ----------------------------- */

  listUsers(): User[] {
    return (
      this.db.prepare('SELECT * FROM users ORDER BY role, name').all() as Row[]
    ).map(toUser);
  }

  getUser(id: string): User {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
      | Row
      | undefined;
    if (!row) throw new NotFoundException('User not found');
    return toUser(row);
  }

  async createUser(input: {
    username: string;
    name: string;
    role: Role;
    password: string;
  }): Promise<User> {
    const username = input.username.trim().toLowerCase();
    if (!USERNAME_RE.test(username))
      throw new BadRequestException(
        'Username: 3-64 characters, lowercase letters, digits, or . _ - @ +',
      );
    const problem = passwordProblem(input.password);
    if (problem) throw new BadRequestException(problem);
    const name = input.name.trim();
    if (!name) throw new BadRequestException('Name is required');
    const exists = this.db
      .prepare('SELECT 1 FROM users WHERE username = ?')
      .get(username);
    if (exists) throw new ConflictException(`"${username}" is already taken`);
    const id = randomUUID();
    this.db
      .prepare(
        'INSERT INTO users (id, username, name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(
        id,
        username,
        name,
        input.role,
        await hashPassword(input.password),
        new Date().toISOString(),
      );
    return this.getUser(id);
  }

  /** Admin edits. `actorId` may not demote, disable or delete themselves (no locking out the last admin by accident). */
  async updateUser(
    actorId: string,
    id: string,
    patch: { name?: string; role?: Role; disabled?: boolean; password?: string },
  ): Promise<User> {
    const user = this.getUser(id);
    if (id === actorId && (patch.role === 'officer' || patch.disabled))
      throw new BadRequestException("You can't demote or disable your own account");
    if (
      user.role === 'admin' &&
      (patch.role === 'officer' || patch.disabled) &&
      this.activeAdmins() <= 1
    )
      throw new BadRequestException('There must be at least one active admin');
    if (patch.name !== undefined) {
      const name = patch.name.trim();
      if (!name) throw new BadRequestException('Name is required');
      this.db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, id);
    }
    if (patch.role) this.db.prepare('UPDATE users SET role = ? WHERE id = ?').run(patch.role, id);
    if (patch.disabled !== undefined) {
      this.db
        .prepare('UPDATE users SET disabled = ? WHERE id = ?')
        .run(patch.disabled ? 1 : 0, id);
      if (patch.disabled) this.endSessions(id);
    }
    if (patch.password !== undefined) await this.setPassword(id, patch.password);
    return this.getUser(id);
  }

  deleteUser(actorId: string, id: string) {
    const user = this.getUser(id);
    if (id === actorId) throw new BadRequestException("You can't delete your own account");
    if (user.role === 'admin' && !user.disabled && this.activeAdmins() <= 1)
      throw new BadRequestException('There must be at least one active admin');
    this.db.prepare('DELETE FROM users WHERE id = ?').run(id);
  }

  async changeOwnPassword(id: string, current: string, next: string) {
    const row = this.db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(id) as { password_hash: string } | undefined;
    if (!row || !(await verifyPassword(current, row.password_hash)))
      throw new BadRequestException('Current password is wrong');
    await this.setPassword(id, next);
  }

  /** Sets a password and signs the user out everywhere. */
  private async setPassword(id: string, password: string) {
    const problem = passwordProblem(password);
    if (problem) throw new BadRequestException(problem);
    this.db
      .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .run(await hashPassword(password), id);
    this.endSessions(id);
  }

  private endSessions(userId: string) {
    this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  }

  private activeAdmins() {
    return (
      this.db
        .prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND disabled = 0")
        .get() as { n: number }
    ).n;
  }
}
