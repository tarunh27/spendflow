import express from 'express';
import { getDbStatus, isMongoConnectionError } from '../config/db.js';
import { createRequireDatabase } from '../middleware/dbReady.js';
import { User } from '../models/User.js';
import {
  isValidEmail,
  normalizeEmail,
  signAuthToken,
  toSafeUser,
  verifyPassword
} from '../utils/auth.js';

/**
 * Creates role-specific login routes; employee and accounts share the employee portal.
 * @param {{ jwtSecret: string, jwtExpiresIn?: string, UserModel?: typeof User, requireAuth: express.RequestHandler, getDbStatusFn?: () => object }} options
 */
export function createAuthRouter({
  jwtSecret,
  jwtExpiresIn = '7d',
  UserModel = User,
  requireAuth,
  getDbStatusFn = getDbStatus
}) {
  const router = express.Router();
  const requireDatabase = createRequireDatabase({
    getConnection: () => UserModel.db,
    getDbStatusFn
  });

  async function handleRoleLogin(req, res, expectedRoles, wrongRoleMessage) {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !isValidEmail(email) || !password) {
      return res.status(400).json({
        ok: false,
        errorCode: 'INVALID_INPUT',
        error: 'Valid email and password are required'
      });
    }

    let user;
    try {
      user = await UserModel.findOne({ email });
    } catch (err) {
      if (isMongoConnectionError(err, UserModel.db)) {
        return res.status(503).json({
          ok: false,
          errorCode: 'DATABASE_UNAVAILABLE',
          error: 'Database is unavailable. Check the MongoDB connection and try again.'
        });
      }
      throw err;
    }

    const isPasswordValid = await verifyPassword(password, user?.passwordHash);

    if (!user || !isPasswordValid) {
      return res.status(401).json({
        ok: false,
        errorCode: 'INVALID_CREDENTIALS',
        error: 'Invalid email or password'
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({
        ok: false,
        errorCode: 'ACCOUNT_DEACTIVATED',
        error: 'Account is deactivated'
      });
    }

    if (!expectedRoles.includes(user.role)) {
      return res.status(403).json({
        ok: false,
        errorCode: 'FORBIDDEN_ROLE',
        error: wrongRoleMessage
      });
    }

    const token = signAuthToken(user, jwtSecret, jwtExpiresIn);
    return res.status(200).json({
      ok: true,
      token,
      user: toSafeUser(user)
    });
  }

  router.post('/employee/login', requireDatabase, async (req, res, next) => {
    try {
      return await handleRoleLogin(
        req,
        res,
        ['employee', 'accounts'],
        'Access denied: please use the Admin login portal'
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/admin/login', requireDatabase, async (req, res, next) => {
    try {
      return await handleRoleLogin(
        req,
        res,
        ['admin'],
        'Access denied: admin privileges required'
      );
    } catch (err) {
      return next(err);
    }
  });

  router.get('/me', requireDatabase, requireAuth, (req, res) => {
    res.status(200).json({
      ok: true,
      user: req.user
    });
  });

  return router;
}
