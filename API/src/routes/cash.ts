import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

router.get('/current', async (req, res) => {
    const session = await prisma.cashSession.findFirst({
        where: { status: 'ABERTA' },
        include: { movements: { orderBy: { createdAt: 'desc' } } },
    });
    res.json(session || null);
});

router.post('/open', async (req, res) => {
    const { openingAmount } = req.body;
    const existing = await prisma.cashSession.findFirst({ where: { status: 'ABERTA' } });
    if (existing) return res.status(400).json({ error: 'Já existe um caixa aberto' });
    const session = await prisma.cashSession.create({
        data: { openingAmount: Number(openingAmount) || 0, status: 'ABERTA' },
    });
    res.status(201).json(session);
});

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

async function getCashSummary(sessionId: number) {
    const session = await prisma.cashSession.findUnique({
        where: { id: sessionId },
        include: { movements: true },
    });
    if (!session) return null;

    const sales = await prisma.sale.findMany({
        where: { createdAt: { gte: session.openedAt } },
    });

    const dinheiro = sales.filter(s => s.paymentMethod === 'Dinheiro').reduce((s, v) => s + v.totalAmount, 0);
    const pix = sales.filter(s => s.paymentMethod === 'PIX').reduce((s, v) => s + v.totalAmount, 0);
    const cartao = sales.filter(s => s.paymentMethod === 'Cartão').reduce((s, v) => s + v.totalAmount, 0);
    const outros = sales.filter(s => !['Dinheiro', 'PIX', 'Cartão'].includes(s.paymentMethod || '')).reduce((s, v) => s + v.totalAmount, 0);

    const entradas = session.movements.filter(m => m.type === 'ENTRADA').reduce((s, m) => s + m.amount, 0);
    const retiradas = session.movements.filter(m => m.type === 'RETIRADA').reduce((s, m) => s + m.amount, 0);

    const esperado = session.openingAmount + dinheiro + entradas - retiradas;

    return {
        openingAmount: session.openingAmount,
        vendasDinheiro: dinheiro,
        vendasPix: pix,
        vendasCartao: cartao,
        vendasOutros: outros,
        vendasTotal: dinheiro + pix + cartao + outros,
        vendasCount: sales.length,
        entradas,
        retiradas,
        esperado,
        movements: session.movements,
    };
}

router.get('/summary', async (req, res) => {
    const session = await prisma.cashSession.findFirst({ where: { status: 'ABERTA' } });
    if (!session) return res.status(400).json({ error: 'Nenhum caixa aberto' });
    const summary = await getCashSummary(session.id);
    res.json(summary);
});

router.post('/close', async (req, res) => {
    const { closingAmount } = req.body;
    const session = await prisma.cashSession.findFirst({ where: { status: 'ABERTA' } });
    if (!session) return res.status(400).json({ error: 'Nenhum caixa aberto' });

    const summary = await getCashSummary(session.id);
    if (!summary) return res.status(400).json({ error: 'Erro ao calcular resumo' });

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
        vendasDinheiro: summary.vendasDinheiro,
        vendasPix: summary.vendasPix,
        vendasCartao: summary.vendasCartao,
        vendasTotal: summary.vendasTotal,
        entradas: summary.entradas,
        retiradas: summary.retiradas,
        expected: summary.esperado,
        difference: (Number(closingAmount) || 0) - summary.esperado,
    });
});

router.get('/history', async (req, res) => {
    const sessions = await prisma.cashSession.findMany({
        orderBy: { openedAt: 'desc' },
        include: { movements: true },
    });
    res.json(sessions);
});

export default router;