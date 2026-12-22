import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

// Listar OS (opcionalmente filtrar por cliente: ?customerId=1 ou ?q=nome)
router.get('/', async (req, res) => {
    const { customerId, q } = req.query;

    const where: any = {};
    if (customerId) where.customerId = Number(customerId);
    if (q) {
        where.OR = [
            { customer: { name: { contains: String(q), mode: 'insensitive' } } },
            { deviceModel: { contains: String(q), mode: 'insensitive' } },
            { reportedIssue: { contains: String(q), mode: 'insensitive' } },
        ];
    }

    const orders = await prisma.serviceOrder.findMany({
        where,
        include: { customer: true, items: { include: { product: true } } },
        orderBy: { createdAt: 'desc' },
    });
    res.json(orders);
});

// Buscar OS por ID
router.get('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const order = await prisma.serviceOrder.findUnique({
        where: { id },
        include: { customer: true, items: { include: { product: true } } },
    });
    if (!order) return res.status(404).json({ error: 'OS não encontrada' });
    res.json(order);
});

// Criar OS
router.post('/', async (req, res) => {
    const { customerId, deviceModel, reportedIssue, diagnosis } = req.body;
    if (!customerId || !deviceModel || !reportedIssue) {
        return res.status(400).json({ error: 'customerId, deviceModel e reportedIssue são obrigatórios' });
    }
    const order = await prisma.serviceOrder.create({
        data: { customerId, deviceModel, reportedIssue, diagnosis, status: 'ABERTA' },
        include: { customer: true },
    });
    res.status(201).json(order);
});

// Atualizar OS
router.put('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const { status, diagnosis, totalAmount } = req.body;
    try {
        const order = await prisma.serviceOrder.update({
            where: { id },
            data: { status, diagnosis, totalAmount },
        });
        res.json(order);
    } catch {
        res.status(404).json({ error: 'OS não encontrada' });
    }
});

// Adicionar item
router.post('/:id/items', async (req, res) => {
    const serviceOrderId = Number(req.params.id);
    const { productId, quantity, unitPrice } = req.body;
    if (!productId || !quantity) return res.status(400).json({ error: 'productId e quantity são obrigatórios' });

    try {
        const item = await prisma.serviceOrderItem.create({
            data: { serviceOrderId, productId, quantity, unitPrice: unitPrice ?? 0 },
            include: { product: true },
        });
        const allItems = await prisma.serviceOrderItem.findMany({ where: { serviceOrderId } });
        const total = allItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
        await prisma.serviceOrder.update({ where: { id: serviceOrderId }, data: { totalAmount: total } });
        res.status(201).json(item);
    } catch (error) {
        res.status(400).json({ error: (error as Error).message });
    }
});

// Remover item
router.delete('/:id/items/:itemId', async (req, res) => {
    const serviceOrderId = Number(req.params.id);
    const itemId = Number(req.params.itemId);
    try {
        await prisma.serviceOrderItem.delete({ where: { id: itemId } });
        const allItems = await prisma.serviceOrderItem.findMany({ where: { serviceOrderId } });
        const total = allItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
        await prisma.serviceOrder.update({ where: { id: serviceOrderId }, data: { totalAmount: total } });
        res.status(204).send();
    } catch {
        res.status(404).json({ error: 'Item não encontrado' });
    }
});

// Deletar OS
router.delete('/:id', async (req, res) => {
    const id = Number(req.params.id);
    try {
        await prisma.serviceOrderItem.deleteMany({ where: { serviceOrderId: id } });
        await prisma.serviceOrder.delete({ where: { id } });
        res.status(204).send();
    } catch {
        res.status(400).json({ error: 'Não foi possível excluir a OS' });
    }
});

export default router;