import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

// Caixa aberto atual
router.get('/current', async (req, res) => {
    const session = await prisma.cashSession.findFirst({
        where: { status: 'ABERTA' },
        include: { movements: { orderBy: { createdAt: 'desc' } } },
    });
    res.json(session || null);
});

// Abrir caixa
router.post('/open', async (req, res) => {
    const { openingAmount } = req.body;
    const existing = await prisma.cashSession.findFirst({ where: { status: 'ABERTA' } });
    if (existing) return res.status(400).json({ error: 'Já existe um caixa aberto' });
    const session = await prisma.cashSession.create({
        data: { openingAmount: Number(openingAmount) || 0, status: 'ABERTA' },
    });
    res.status(201).json(session);
});

// Movimentação: ENTRADA ou RETIRADA
router.post('/movement', async (req, res) => {
    const { type, amount, description } = req.body;
    if (!['ENTRADA', 'RETIRADA'].includes(type)) {
        return res.status(400).json({ error: 'Tipo deve ser ENTRADA ou RETIRADA' });
    }
    const session = await prisma.cashSession.findFirst({ where: { status: 'ABERTA' } });
    if (!session) return res.status(400).json({ error: 'Nenhum caixa aberto' });
    const movement = await prisma.cashMovement.create({
        data: { cashSessionId: session.id, type, amount: Number(amount) || 0, description },
    });
    res.status(201).json(movement);
});

// Resumo do caixa atual
router.get('/summary', async (req, res) => {
    const session = await prisma.cashSession.findFirst({
        where: { status: 'ABERTA' },
        include: { movements: true },
    });
    if (!session) return res.status(400).json({ error: 'Nenhum caixa aberto' });

    const sales = await prisma.sale.aggregate({
        _sum: { totalAmount: true },
        _count: true,
        where: { createdAt: { gte: session.openedAt } },
    });

    const entradas = session.movements.filter(m => m.type === 'ENTRADA').reduce((s, m) => s + m.amount, 0);
    const retiradas = session.movements.filter(m => m.type === 'RETIRADA').reduce((s, m) => s + m.amount, 0);
    const vendas = sales._sum.totalAmount || 0;
    const esperado = session.openingAmount + vendas + entradas - retiradas;

    res.json({
        openingAmount: session.openingAmount,
        vendas,
        vendasCount: sales._count,
        entradas,
        retiradas,
        esperado,
        movements: session.movements,
    });
});

// Fechar caixa
router.post('/close', async (req, res) => {
    const { closingAmount } = req.body;
    const session = await prisma.cashSession.findFirst({
        where: { status: 'ABERTA' },
        include: { movements: true },
    });
    if (!session) return res.status(400).json({ error: 'Nenhum caixa aberto' });

    const sales = await prisma.sale.aggregate({
        _sum: { totalAmount: true },
        _count: true,
        where: { createdAt: { gte: session.openedAt } },
    });

    const entradas = session.movements.filter(m => m.type === 'ENTRADA').reduce((s, m) => s + m.amount, 0);
    const retiradas = session.movements.filter(m => m.type === 'RETIRADA').reduce((s, m) => s + m.amount, 0);
    const vendas = sales._sum.totalAmount || 0;
    const esperado = session.openingAmount + vendas + entradas - retiradas;

    const closed = await prisma.cashSession.update({
        where: { id: session.id },
        data: {
            closedAt: new Date(),
            closingAmount: Number(closingAmount) || 0,
            status: 'FECHADA',
        },
        include: { movements: true },
    });

    res.json({
        ...closed,
        vendas,
        vendasCount: sales._count,
        entradas,
        retiradas,
        expected: esperado,
        difference: (Number(closingAmount) || 0) - esperado,
    });
});

// Histórico
router.get('/history', async (req, res) => {
    const sessions = await prisma.cashSession.findMany({
        orderBy: { openedAt: 'desc' },
        include: { movements: true },
    });
    res.json(sessions);
});

export default router;