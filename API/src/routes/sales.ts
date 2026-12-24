import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

router.get('/', async (req, res) => {
    const sales = await prisma.sale.findMany({
        include: { items: { include: { product: true } }, customer: true },
        orderBy: { createdAt: 'desc' },
    });
    res.json(sales);
});

router.post('/', async (req, res) => {
    const { items, paymentMethod, discount = 0, amountPaid = 0, customerId } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'items é obrigatório' });
    }

    try {
        const sale = await prisma.$transaction(async (tx) => {
            let subtotal = 0;
            const saleItems = [];

            for (const item of items) {
                const product = await tx.product.findUnique({ where: { id: item.productId } });
                if (!product) throw new Error(`Produto ${item.productId} não encontrado`);

                if (!product.isService) {
                    const result = await tx.product.updateMany({
                        where: { id: product.id, stock: { gte: item.quantity } },
                        data: { stock: { decrement: item.quantity } },
                    });
                    if (result.count === 0) throw new Error(`Estoque insuficiente para ${product.name}`);
                }

                // Usa o preço digitado no carrinho (se veio), senão o preço de venda do cadastro
                const unitPrice = item.unitPrice != null ? Number(item.unitPrice) : product.salePrice;

                subtotal += unitPrice * item.quantity;
                saleItems.push({ productId: product.id, quantity: item.quantity, unitPrice });
            }

            const totalAmount = Math.max(0, subtotal - Number(discount));
            const change = Math.max(0, Number(amountPaid) - totalAmount);

            return tx.sale.create({
                data: {
                    totalAmount,
                    discount: Number(discount),
                    paymentMethod,
                    amountPaid: Number(amountPaid),
                    change,
                    customerId: customerId ? Number(customerId) : null,
                    items: { create: saleItems },
                },
                include: { items: { include: { product: true } }, customer: true },
            });
        });

        res.status(201).json(sale);
    } catch (error) {
        res.status(400).json({ error: (error as Error).message });
    }
});

router.delete('/:id', async (req, res) => {
    const id = Number(req.params.id);
    try {
        await prisma.$transaction(async (tx) => {
            const sale = await tx.sale.findUnique({ where: { id }, include: { items: true } });
            if (!sale) throw new Error('Venda não encontrada');

            for (const item of sale.items) {
                const product = await tx.product.findUnique({ where: { id: item.productId } });
                if (product && !product.isService) {
                    await tx.product.update({
                        where: { id: product.id },
                        data: { stock: { increment: item.quantity } },
                    });
                }
            }

            await tx.saleItem.deleteMany({ where: { saleId: id } });
            await tx.sale.delete({ where: { id } });
        });
        res.status(204).send();
    } catch (error) {
        res.status(400).json({ error: (error as Error).message });
    }
});

export default router;