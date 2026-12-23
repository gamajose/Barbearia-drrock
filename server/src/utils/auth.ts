import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getDb, getSetting } from '../db/connection.js';

export type UserRole = 'ADMIN' | 'MANAGER' | 'BARBER';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  shopIds: string[];
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface TokenPayload {
  sub: string;
  role: UserRole;
  exp: number;
}

function getSecret(): string {
  return getSetting(getDb(), 'jwt_secret', 'drrock-fallback-secret');
}

export function signToken(userId: string, role: UserRole, expiresInDays = 30): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload: TokenPayload = {
    sub: userId,
    role,
    exp: Math.floor(Date.now() / 1000) + expiresInDays * 86400,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = crypto
      .createHmac('sha256', getSecret())
      .update(`${header}.${body}`)
      .digest('base64url');
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.sub || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function loadAuthUser(userId: string): AuthUser | null {
  const db = getDb();
  const row = db
    .prepare('SELECT id, name, email, role FROM users WHERE id = ? AND active = 1')
    .get(userId) as { id: string; name: string; email: string; role: UserRole } | undefined;
  if (!row) return null;

  let shopIds: string[];
  if (row.role === 'ADMIN') {
    const shops = db.prepare('SELECT id FROM shops WHERE active = 1').all() as Array<{ id: string }>;
    shopIds = shops.map((s) => s.id);
  } else {
    const links = db
      .prepare('SELECT shop_id FROM user_shops WHERE user_id = ?')
      .all(row.id) as Array<{ shop_id: string }>;
    shopIds = links.map((l) => l.shop_id);
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    shopIds,
  };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  const rawToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : queryToken;

  if (!rawToken) {
    res.status(401).json({ error: 'Não autenticado' });
    return;
  }

  const payload = verifyToken(rawToken);
  if (!payload) {
    res.status(401).json({ error: 'Sessão expirada ou inválida' });
    return;
  }

  const user = loadAuthUser(payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Usuário inativo ou não encontrado' });
    return;
  }

  req.user = user;
  next();
}

export function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Não autenticado' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Sem permissão para esta ação' });
      return;
    }
    next();
  };
}
