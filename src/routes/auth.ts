import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import crypto from 'crypto';
import { prisma } from '../lib/prisma.js';
import { hashPassword, verifyPassword, generateToken } from '../lib/auth.js';
import { authenticate, AuthRequest } from '../middleware/auth.js';

const router = Router();

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: { error: 'Muitas tentativas. Tente novamente em 15 minutos.' },
});

const recoverLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 3,
    message: { error: 'Muitas tentativas de recuperação. Tente novamente em 15 minutos.' },
});

function generateRecoveryCode(): string {
    return 'SC-REC-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}

router.post('/login', loginLimiter, async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: 'Usuário e senha são obrigatórios' });
    }
    const user = await prisma.user.findUnique({ where: { username } });
    const valid = user ? await verifyPassword(password, user.passwordHash) : false;
    if (!user || !valid) {
        return res.status(401).json({ error: 'Usuário ou senha inválidos' });
    }
    const token = generateToken({ userId: user.id, username: user.username, role: user.role });
    res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
});

router.get('/me', authenticate, async (req: AuthRequest, res) => {
    res.json({ user: req.user });
});

router.put('/password', authenticate, async (req: AuthRequest, res) => {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Senha atual e nova senha são obrigatórias' });
    }
    if (newPassword.length < 6) {
        return res.status(400).json({ error: 'Nova senha deve ter pelo menos 6 caracteres' });
    }
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });
    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Senha atual incorreta' });
    const passwordHash = await hashPassword(newPassword);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    res.json({ message: 'Senha alterada com sucesso' });
});

router.put('/username', authenticate, async (req: AuthRequest, res) => {
    const { currentPassword, newUsername } = req.body;
    if (!currentPassword || !newUsername) {
        return res.status(400).json({ error: 'Senha atual e novo usuário são obrigatórios' });
    }
    if (newUsername.length < 3) {
        return res.status(400).json({ error: 'Usuário deve ter pelo menos 3 caracteres' });
    }
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });
    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Senha atual incorreta' });
    const exists = await prisma.user.findUnique({ where: { username: newUsername } });
    if (exists && exists.id !== user.id) {
        return res.status(400).json({ error: 'Este usuário já está em uso' });
    }
    await prisma.user.update({ where: { id: user.id }, data: { username: newUsername } });
    const token = generateToken({ userId: user.id, username: newUsername, role: user.role });
    res.json({ message: 'Usuário alterado com sucesso', token, username: newUsername });
});

router.post('/recover', recoverLimiter, async (req, res) => {
    const { recoveryCode, newUsername, newPassword } = req.body;
    if (!recoveryCode || !newUsername || !newPassword) {
        return res.status(400).json({ error: 'Código, novo usuário e nova senha são obrigatórios' });
    }
    if (newPassword.length < 6) {
        return res.status(400).json({ error: 'Nova senha deve ter pelo menos 6 caracteres' });
    }
    if (newUsername.length < 3) {
        return res.status(400).json({ error: 'Usuário deve ter pelo menos 3 caracteres' });
    }
    const users = await prisma.user.findMany();
    let matchedUser = null;
    for (const u of users) {
        if (u.recoveryCodeHash && await verifyPassword(recoveryCode, u.recoveryCodeHash)) {
            matchedUser = u;
            break;
        }
    }
    if (!matchedUser) {
        return res.status(401).json({ error: 'Código de recuperação inválido' });
    }
    const exists = await prisma.user.findUnique({ where: { username: newUsername } });
    if (exists && exists.id !== matchedUser.id) {
        return res.status(400).json({ error: 'Este usuário já está em uso' });
    }
    const passwordHash = await hashPassword(newPassword);
    const newRecoveryCode = generateRecoveryCode();
    const recoveryCodeHash = await hashPassword(newRecoveryCode);
    await prisma.user.update({
        where: { id: matchedUser.id },
        data: { username: newUsername, passwordHash, recoveryCodeHash },
    });
    res.json({
        message: 'Recuperação realizada com sucesso',
        newRecoveryCode,
        username: newUsername,
    });
});

export default router;

// rota para listar todos os usuários

