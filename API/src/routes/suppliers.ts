import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

// Listar fornecedores
router.get('/', async (req, res) => {
    const suppliers = await prisma.supplier.findMany({
        orderBy: { name: 'asc' },
    });
    res.json(suppliers);
});

// Buscar fornecedor por ID (com histórico de compras)
router.get('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const supplier = await prisma.supplier.findUnique({
        where: { id },
        include: {
            entries: {
                include: { product: true },
                orderBy: { createdAt: 'desc' },
            },
        },
    });
    if (!supplier) return res.status(404).json({ error: 'Fornecedor não encontrado' });
    res.json(supplier);
});

// Cadastrar fornecedor
router.post('/', async (req, res) => {
    const { name, phone, document, address } = req.body;
    if (!name) return res.status(400).json({ error: 'Nome é obrigatório' });
    const supplier = await prisma.supplier.create({
        data: { name, phone, document, address },
    });
    res.status(201).json(supplier);
});

// Atualizar fornecedor
router.put('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const { name, phone, document, address } = req.body;
    try {
        const supplier = await prisma.supplier.update({
            where: { id },
            data: { name, phone, document, address },
        });
        res.json(supplier);
    } catch {
        res.status(404).json({ error: 'Fornecedor não encontrado' });
    }
});

// Excluir fornecedor
router.delete('/:id', async (req, res) => {
    const id = Number(req.params.id);
    try {
        await prisma.supplier.delete({ where: { id } });
        res.status(204).send();
    } catch {
        res.status(400).json({ error: 'Não foi possível excluir (pode ter compras vinculadas)' });
    }
});

// Registrar entrada de estoque (compra do fornecedor)
router.post('/entries', async (req, res) => {
    const { supplierId, productId, quantity, unitCost } = req.body;

    if (!supplierId || !productId || !quantity || unitCost == null) {
        return res.status(400).json({ error: 'supplierId, productId, quantity e unitCost são obrigatórios' });
    }

    try {
        const entry = await prisma.$transaction(async (tx) => {
            const totalCost = Number(quantity) * Number(unitCost);

            const created = await tx.stockEntry.create({
                data: {
                    supplierId: Number(supplierId),
                    productId: Number(productId),
                    quantity: Number(quantity),
                    unitCost: Number(unitCost),
                    totalCost,
                },
                include: { supplier: true, product: true },
            });

            await tx.product.update({
                where: { id: Number(productId) },
                data: {
                    stock: { increment: Number(quantity) },
                    costPrice: Number(unitCost),
                },
            });

            return created;
        });

        res.status(201).json(entry);
    } catch (error) {
        res.status(400).json({ error: (error as Error).message });
    }
});

// Listar todas as entradas de estoque
router.get('/entries/all', async (req, res) => {
    const entries = await prisma.stockEntry.findMany({
        include: { supplier: true, product: true },
        orderBy: { createdAt: 'desc' },
    });
    res.json(entries);
});

export default router;