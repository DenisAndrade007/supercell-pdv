import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

router.get('/', async (req, res) => {
    const sales = await prisma.sale.findMany({
        include: { items: { include: { product: true } } },
        orderBy: { createdAt: 'desc' },
    });
    res.json(sales);
});

router.post('/', async (req, res) => {
    const { items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'items é obrigatório e deve ser um array não vazio' });
    }

    try {
        const sale = await prisma.$transaction(async (tx) => {
            let totalAmount = 0;
            const saleItems = [];

            for (const item of items) {
                const product = await tx.product.findUnique({
                    where: { id: item.productId },
                });

                if (!product) {
                    throw new Error(`Produto ${item.productId} não encontrado`);
                }

                if (!product.isService) {
                    const result = await tx.product.updateMany({
                        where: {
                            id: product.id,
                            stock: { gte: item.quantity },
                        },
                        data: {
                            stock: { decrement: item.quantity },
                        },
                    });

                    if (result.count === 0) {
                        throw new Error(`Estoque insuficiente para ${product.name}`);
                    }
                }

                totalAmount += product.salePrice * item.quantity;
                saleItems.push({
                    productId: product.id,
                    quantity: item.quantity,
                    unitPrice: product.salePrice,
                });
            }

            return tx.sale.create({
                data: {
                    totalAmount,
                    items: { create: saleItems },
                },
                include: { items: { include: { product: true } } },
            });
        });

        res.status(201).json(sale);
    } catch (error) {
        res.status(400).json({ error: (error as Error).message });
    }
});

export default router;