import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

router.get('/sales', async (req, res) => {
    const { start, end } = req.query;

    const where: any = {};
    if (start || end) {
        where.createdAt = {};
        if (start) where.createdAt.gte = new Date(start as string);
        if (end) where.createdAt.lte = new Date(end as string);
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