import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

function buildDateFilter(start?: string, end?: string) {
    const where: any = {};
    if (start || end) {
        where.createdAt = {};
        if (start) where.createdAt.gte = new Date(`${start}T00:00:00.000Z`);
        if (end) where.createdAt.lte = new Date(`${end}T23:59:59.999Z`);
    }
    return where;
}

router.get('/sales', async (req, res) => {
    const { start, end } = req.query;
    const where = buildDateFilter(start as string, end as string);

    const sales = await prisma.sale.findMany({
        where,
        include: { items: { include: { product: true } } },
    });

    let totalSales = 0;
    let totalCost = 0;

    for (const sale of sales) {
        totalSales += sale.totalAmount;
        for (const item of sale.items) {
            if (item.product) totalCost += item.product.costPrice * item.quantity;
        }
    }

    res.json({
        totalSales,
        totalCost,
        grossProfit: totalSales - totalCost,
        salesCount: sales.length,
    });
});

router.get('/closing', async (req, res) => {
    const { start, end } = req.query;
    const where = buildDateFilter(start as string, end as string);

    const [sales, entries] = await Promise.all([
        prisma.sale.findMany({
            where,
            include: { items: { include: { product: true } }, customer: true },
            orderBy: { createdAt: 'desc' },
        }),
        prisma.stockEntry.findMany({
            where,
            include: { supplier: true, product: true },
            orderBy: { createdAt: 'desc' },
        }),
    ]);

    const totalEntradas = sales.reduce((s, v) => s + v.totalAmount, 0);
    const totalSaidas = entries.reduce((s, e) => s + e.totalCost, 0);

    res.json({
        entradas: totalEntradas,
        saidas: totalSaidas,
        resultado: totalEntradas - totalSaidas,
        vendasCount: sales.length,
        comprasCount: entries.length,
        vendas: sales.map(s => ({
            id: s.id,
            data: s.createdAt,
            total: s.totalAmount,
            pagamento: s.paymentMethod,
            cliente: s.customer ? s.customer.name : null,
            itens: s.items.map(i => `${i.product ? i.product.name : (i.description || 'Serviço')} x${i.quantity}`).join(', '),
        })),
        compras: entries.map(e => ({
            id: e.id,
            data: e.createdAt,
            fornecedor: e.supplier.name,
            produto: e.product.name,
            quantidade: e.quantity,
            custoUnit: e.unitCost,
            total: e.totalCost,
        })),
    });
});

export default router;