import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

// Listar todos os produtos
router.get('/', async (req, res) => {
    const products = await prisma.product.findMany({
        orderBy: { id: 'asc' },
    });
    res.json(products);
});

// Buscar produto por ID
router.get('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) {
        return res.status(404).json({ error: 'Produto não encontrado' });
    }
    res.json(product);
});

// Criar produto
router.post('/', async (req, res) => {
    const { name, category, costPrice, salePrice, stock, isService } = req.body;

    if (!name || !category || costPrice == null || salePrice == null) {
        return res.status(400).json({ error: 'name, category, costPrice e salePrice são obrigatórios' });
    }

    const product = await prisma.product.create({
        data: {
            name,
            category,
            costPrice,
            salePrice,
            stock: stock ?? 0,
            isService: isService ?? false,
        },
    });
    res.status(201).json(product);
});

// Atualizar produto
router.put('/:id', async (req, res) => {
    const id = Number(req.params.id);
    const { name, category, costPrice, salePrice, stock, isService } = req.body;

    try {
        const product = await prisma.product.update({
            where: { id },
            data: { name, category, costPrice, salePrice, stock, isService },
        });
        res.json(product);
    } catch {
        res.status(404).json({ error: 'Produto não encontrado' });
    }
});

// Deletar produto
router.delete('/:id', async (req, res) => {
    const id = Number(req.params.id);
    try {
        await prisma.product.delete({ where: { id } });
        res.status(204).send();
    } catch {
        res.status(404).json({ error: 'Produto não encontrado' });
    }
});

export default router;