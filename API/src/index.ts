import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import productsRouter from './routes/products.js';
import salesRouter from './routes/sales.js';
import reportsRouter from './routes/reports.js';
import authRouter from './routes/auth.js';
import customersRouter from './routes/customers.js';
import serviceOrdersRouter from './routes/service-orders.js';
import cashRouter from './routes/cash.js';
import suppliersRouter from './routes/suppliers.js';
import { authenticate } from './middleware/auth.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', '..', 'INTERFACE')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '..', '..', 'INTERFACE', 'index.html'));
});

app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, '..', '..', 'INTERFACE', 'login.html'));
});

app.get('/cliente.html', (req, res) => {
    res.sendFile(path.join(__dirname, '..', '..', 'INTERFACE', 'cliente.html'));
});

app.use('/api/auth', authRouter);
app.use('/api/products', authenticate, productsRouter);
app.use('/api/sales', authenticate, salesRouter);
app.use('/api/reports', authenticate, reportsRouter);
app.use('/api/customers', authenticate, customersRouter);
app.use('/api/service-orders', authenticate, serviceOrdersRouter);
app.use('/api/cash', authenticate, cashRouter);
app.use('/api/suppliers', authenticate, suppliersRouter);

app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});