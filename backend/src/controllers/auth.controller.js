import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { BadRequestError, UnauthorizedError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const token = jwt.sign(
      { sub: user.id, role: user.role.code },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn }
    );

    await recordAuditLog(prisma, {
      userId: user.id,
      userRole: user.role.code,
      action: 'LOGIN',
      entityType: 'User',
      entityId: user.id,
      referenceNumber: user.code,
      ipAddress: req.ip,
    });

    return sendSuccess(
      res,
      {
        token,
        user: {
          id: user.id,
          code: user.code,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role.code,
          roleName: user.role.name,
        },
      },
      'Logged in successfully'
    );
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { role: true },
    });
    return sendSuccess(res, {
      id: user.id,
      code: user.code,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role.code,
      roleName: user.role.name,
    });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      throw new BadRequestError('Current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });
    return sendSuccess(res, null, 'Password updated successfully');
  } catch (err) {
    next(err);
  }
}

export async function listUsers(req, res, next) {
  try {
    const { role } = req.query;
    const where = role ? { role: { code: role } } : {};
    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        code: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        role: { select: { code: true, name: true } },
      },
      orderBy: { id: 'asc' },
    });
    return sendSuccess(res, users);
  } catch (err) {
    next(err);
  }
}
