import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

router.get('/', async (req, res) => {
    const q = String(req.query.q || '').trim();
    const customers = await prisma.customer.findMany({
        where: q ? { name: { contains: q, mode: 'insensitive' } } : undefined,
        orderBy: { name: 'asc' },
    });
    res.json(customers);
});

router.get('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const customer = await prisma.customer.findUnique({
        where: { id },
        include: {
            serviceOrders: {
                include: { items: { include: { product: true } } },
                orderBy: { createdAt: 'desc' },
            },
            sales: {
                include: { items: { include: { product: true } } },
                orderBy: { createdAt: 'desc' },
            },
        },
    });
    if (!customer) return res.status(404).json({ error: 'Cliente não encontrado' });
    res.json(customer);
});

router.post('/', async (req, res) => {
    const { name, cpf, phone, address } = req.body;
    if (!name) return res.status(400).json({ error: 'Nome é obrigatório' });
    const customer = await prisma.customer.create({
        data: { name, cpf, phone, address },
    });
    res.status(201).json(customer);
});

router.put('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const { name, cpf, phone, address } = req.body;
    try {
        const customer = await prisma.customer.update({
            where: { id },
            data: { name, cpf, phone, address },
        });
        res.json(customer);
    } catch {
        res.status(404).json({ error: 'Cliente não encontrado' });
    }
});

router.delete('/:id', async (req, res) => {
    const id = Number(req.params.id);
    try {
        await prisma.customer.delete({ where: { id } });
        res.status(204).send();
    } catch {
        res.status(400).json({ error: 'Não foi possível excluir o cliente' });
    }
});

export default router;