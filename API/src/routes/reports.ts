import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

router.get('/sales', async (req, res) => {
    const { start, end } = req.query;

    const where: any = {};
    if (start || end) {
        where.createdAt = {};
        if (start) {
            const s = new Date(`${start}T00:00:00.000Z`);
            where.createdAt.gte = s;
        }
        if (end) {
            const e = new Date(`${end}T23:59:59.999Z`);
            where.createdAt.lte = e;
        }
    }

    const sales = await prisma.sale.findMany({
        where,
        include: { items: { include: { product: true } } },
    });

    let totalSales = 0;
    let totalCost = 0;

    for (const sale of sales) {
        totalSales += sale.totalAmount;
        for (const item of sale.items) {
            totalCost += item.product.costPrice * item.quantity;
        }
    }

    res.json({
        totalSales,
        totalCost,
        grossProfit: totalSales - totalCost,
        salesCount: sales.length,
    });
});

export default router;