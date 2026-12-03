import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { fail } from '@outreach/shared';
import { config } from '../config';

export type AuthUser = { userId: string; email: string };

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const adminKey = req.header('x-admin-api-key');
  if (config.adminApiKey && adminKey && adminKey === config.adminApiKey) {
    req.user = { userId: 'admin-key', email: 'admin@system' };
    next();
    return;
  }

  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json(fail('UNAUTHORIZED', 'Missing or invalid authorization'));
    return;
  }

  try {
    const token = header.slice(7);
    const payload = jwt.verify(token, config.jwtSecret) as AuthUser;
    req.user = payload;
    next();
  } catch {
    res.status(401).json(fail('UNAUTHORIZED', 'Invalid or expired token'));
  }
}
