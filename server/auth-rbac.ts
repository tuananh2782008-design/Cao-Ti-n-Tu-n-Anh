import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/**
 * Phase 5E — Authentication, Scrypt Password Hashing, Bearer Session Tokens & RBAC
 *
 * Security controls:
 * - Passwords hashed with crypto.scryptSync + 16-byte random salt, verified via crypto.timingSafeEqual.
 * - Optional process.env.ADMIN_BOOTSTRAP_PASSCODE overrides claimed fallback when set.
 * - When ADMIN_BOOTSTRAP_PASSCODE is unset and no admin exists yet, allows a one-time atomic
 *   first-run Owner claim (locks itself immediately after first claim).
 * - Session tokens are HMAC-SHA256 signed (process.env.SESSION_SIGNING_SECRET or ephemeral
 *   crypto.randomBytes(32) in memory) and passed strictly via Authorization: Bearer header
 *   (stored in React memory only — NEVER localStorage/sessionStorage).
 */

export type AdminRole =
  | 'owner'
  | 'admin'
  | 'editor'
  | 'verifier'
  | 'moderator'
  | 'viewer';

export type AdminPermission =
  | 'view_candidates'
  | 'edit_candidates'
  | 'run_import'
  | 'view_vendors'
  | 'edit_vendors'
  | 'manage_locations'
  | 'verify_vendors'
  | 'publish_vendors'
  | 'unpublish_vendors'
  | 'view_consents'
  | 'manage_consents'
  | 'moderate_reports'
  | 'view_audit_logs'
  | 'manage_roles'
  | 'use_internal_preview';

export const ROLE_PERMISSION_MATRIX: Record<AdminRole, readonly AdminPermission[]> = {
  owner: [
    'view_candidates',
    'edit_candidates',
    'run_import',
    'view_vendors',
    'edit_vendors',
    'manage_locations',
    'verify_vendors',
    'publish_vendors',
    'unpublish_vendors',
    'view_consents',
    'manage_consents',
    'moderate_reports',
    'view_audit_logs',
    'manage_roles',
    'use_internal_preview',
  ],
  admin: [
    'view_candidates',
    'edit_candidates',
    'run_import',
    'view_vendors',
    'edit_vendors',
    'manage_locations',
    'verify_vendors',
    'publish_vendors',
    'unpublish_vendors',
    'view_consents',
    'manage_consents',
    'moderate_reports',
    'view_audit_logs',
    'manage_roles',
    'use_internal_preview',
  ],
  editor: [
    'view_candidates',
    'edit_candidates',
    'run_import',
    'view_vendors',
    'edit_vendors',
    'use_internal_preview',
  ],
  verifier: [
    'view_candidates',
    'view_vendors',
    'manage_locations',
    'verify_vendors',
    'view_consents',
    'use_internal_preview',
  ],
  moderator: [
    'view_candidates',
    'view_vendors',
    'moderate_reports',
    'view_audit_logs',
    'use_internal_preview',
  ],
  viewer: [
    'view_candidates',
    'view_vendors',
    'view_audit_logs',
    'use_internal_preview',
  ],
};

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  displayName: string;
  role: AdminRole;
  exp: number;
  jti: string;
}

export interface InternalPreviewSessionState {
  enabled: boolean;
  enabledAt: string;
  actorId: string;
  actorEmail: string;
  actorRole: AdminRole;
}

export interface AuthenticatedRequest extends Request {
  adminUser?: AuthenticatedAdmin;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const EPHEMERAL_SIGNING_KEY = crypto.randomBytes(32).toString('hex');
const revokedTokenIds = new Set<string>();
const internalPreviewSessions = new Map<string, InternalPreviewSessionState>();

function getSigningSecret(): string {
  const fromEnv = process.env.SESSION_SIGNING_SECRET?.trim();
  return fromEnv && fromEnv.length >= 16 ? fromEnv : EPHEMERAL_SIGNING_KEY;
}

export function hashPasswordScrypt(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordScrypt(plainPassword: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexKey] = parts;
  if (!salt || !hexKey) return false;
  try {
    const derived = crypto.scryptSync(plainPassword, salt, 64);
    const storedBuf = Buffer.from(hexKey, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

export function verifyEnvBootstrapPasscode(candidatePassword: string): boolean {
  const envPass = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
  if (!envPass) return false;
  const a = Buffer.from(candidatePassword);
  const b = Buffer.from(envPass);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function signAdminToken(payload: Omit<AuthenticatedAdmin, 'exp' | 'jti'>): {
  token: string;
  expiresAt: string;
} {
  const exp = Date.now() + SESSION_TTL_MS;
  const jti = crypto.randomUUID();
  const body: AuthenticatedAdmin = { ...payload, exp, jti };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifyAdminToken(token: string): AuthenticatedAdmin | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as AuthenticatedAdmin;
    if (!parsed.id || !parsed.email || !parsed.role || !parsed.jti) return null;
    if (typeof parsed.exp !== 'number' || Date.now() >= parsed.exp) return null;
    if (revokedTokenIds.has(parsed.jti)) return null;
    if (!(parsed.role in ROLE_PERMISSION_MATRIX)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeAdminToken(jti: string): void {
  revokedTokenIds.add(jti);
  internalPreviewSessions.delete(jti);
}

export function setInternalPreviewSession(
  jti: string,
  state: InternalPreviewSessionState | null
): void {
  if (!state || !state.enabled) {
    internalPreviewSessions.delete(jti);
    return;
  }
  internalPreviewSessions.set(jti, state);
}

export function getInternalPreviewSession(jti: string): InternalPreviewSessionState | null {
  return internalPreviewSessions.get(jti) ?? null;
}

export function isInternalPreviewActiveForToken(jti: string): boolean {
  if (revokedTokenIds.has(jti)) return false;
  return Boolean(internalPreviewSessions.get(jti)?.enabled);
}

export function roleHasPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSION_MATRIX[role]?.includes(permission) ?? false;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Yêu cầu xác thực tài khoản quản trị (Bearer token).',
    });
    return;
  }
  const admin = verifyAdminToken(token);
  if (!admin) {
    res.status(401).json({
      error: 'INVALID_OR_EXPIRED_SESSION',
      message: 'Phiên đăng nhập quản trị không hợp lệ hoặc đã hết hạn.',
    });
    return;
  }
  req.adminUser = admin;
  next();
}

export function requirePermission(permission: AdminPermission) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const admin = req.adminUser;
    if (!admin) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Chưa xác thực quản trị.',
      });
      return;
    }
    if (!roleHasPermission(admin.role, permission)) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: `Vai trò "${admin.role}" không có quyền thực hiện thao tác "${permission}".`,
      });
      return;
    }
    next();
  };
}
