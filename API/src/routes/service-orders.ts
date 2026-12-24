import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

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

router.get('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const order = await prisma.serviceOrder.findUnique({
        where: { id },
        include: { customer: true, items: { include: { product: true } } },
    });
    if (!order) return res.status(404).json({ error: 'OS não encontrada' });
    res.json(order);
});

router.post('/', async (req, res) => {
    const { customerId, deviceModel, reportedIssue, diagnosis, totalAmount } = req.body;
    if (!customerId || !deviceModel || !reportedIssue) {
        return res.status(400).json({ error: 'customerId, deviceModel e reportedIssue são obrigatórios' });
    }
    const order = await prisma.serviceOrder.create({
        data: { customerId, deviceModel, reportedIssue, diagnosis, totalAmount: Number(totalAmount) || 0, status: 'ABERTA' },
        include: { customer: true },
    });
    res.status(201).json(order);
});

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

router.post('/:id/finish', async (req, res) => {
    const id = Number(req.params.id);
    const { paymentMethod = 'Dinheiro', totalAmount } = req.body;

    try {
        const result = await prisma.$transaction(async (tx) => {
            const order = await tx.serviceOrder.findUnique({
                where: { id },
                include: { items: { include: { product: true } }, customer: true },
            });
            if (!order) throw new Error('OS não encontrada');
            if (order.status === 'CONCLUIDA') throw new Error('OS já está concluída');

            const total = totalAmount != null && Number(totalAmount) > 0
                ? Number(totalAmount)
                : order.totalAmount > 0
                    ? order.totalAmount
                    : order.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);

            if (!total || total <= 0) throw new Error('Informe o valor da OS antes de finalizar');

            const saleItems = order.items.length > 0
                ? order.items.map(i => ({
                    productId: i.productId,
                    quantity: i.quantity,
                    unitPrice: i.unitPrice,
                }))
                : [{
                    description: order.reportedIssue,
                    quantity: 1,
                    unitPrice: total,
                }];

            const sale = await tx.sale.create({
                data: {
                    totalAmount: total,
                    discount: 0,
                    paymentMethod,
                    amountPaid: total,
                    change: 0,
                    customerId: order.customerId,
                    items: { create: saleItems },
                },
                include: { items: { include: { product: true } }, customer: true },
            });

            const updated = await tx.serviceOrder.update({
                where: { id },
                data: { status: 'CONCLUIDA', totalAmount: total },
                include: { customer: true, items: { include: { product: true } } },
            });

            return { sale, order: updated };
        });

        res.json(result);
    } catch (error) {
        res.status(400).json({ error: (error as Error).message });
    }
});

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