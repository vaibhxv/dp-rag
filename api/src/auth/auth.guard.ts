import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { AuthService, type Role, type User } from './auth.service.js';

export const SESSION_COOKIE = 'disha_session';

const PUBLIC_KEY = 'auth:public';
const ROLES_KEY = 'auth:roles';

/** No sign-in needed (login itself). */
export const Public = () => SetMetadata(PUBLIC_KEY, true);
/** Only these roles may call the route. Without it, any signed-in user may. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export type AuthedRequest = Request & { user?: User; sessionToken?: string };

/** The signed-in user (set by AuthGuard). */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<AuthedRequest>().user,
);

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/** HTTPS as seen by the browser (Funnel terminates TLS, Next forwards the header). */
const isHttps = (req: Request) => req.secure;

export function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
  expiresAt: number,
) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps(req),
    path: '/',
    expires: new Date(expiresAt),
  });
}

export function clearSessionCookie(req: Request, res: Response) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps(req),
    path: '/',
  });
}

/** Client IP for login throttling ('trust proxy' is set for loopback hops, so this is the visitor's address). */
export const clientIp = (req: Request) =>
  req.ip || req.socket.remoteAddress || 'unknown';

/**
 * Global guard: every route needs a valid session cookie unless marked
 * @Public(); @Roles(...) further limits it. Registered as APP_GUARD.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets)) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token = readCookie(req, SESSION_COOKIE);
    const session = token ? this.auth.userForToken(token) : null;
    if (!token || !session) throw new UnauthorizedException('Sign in to continue');
    req.user = session.user;
    req.sessionToken = token;
    // Keep the cookie's expiry in step with the sliding session.
    setSessionCookie(req, ctx.switchToHttp().getResponse<Response>(), token, session.expiresAt);

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    if (roles && !roles.includes(session.user.role)) {
      throw new ForbiddenException('Only an admin can do this');
    }
    return true;
  }
}
