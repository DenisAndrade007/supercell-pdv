import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';
import bcrypt from 'bcrypt';
import crypto from 'crypto';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

function generateRecoveryCode(): string {
    return 'SC-REC-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}

const defaultServices = [
    'Troca de tela',
    'Troca de bateria',
    'Troca de base',
    'Reparo de placa',
    'Película',
    'Conector de carga',
    'Troca de câmera',
    'Alto-falante',
    'Desbloqueio',
];

async function main() {
    const username = 'admin';
    const password = 'supercell123';

    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
        console.log(`Usuário ${username} já existe`);
        if (!existing.recoveryCodeHash) {
            const code = generateRecoveryCode();
            const hash = await bcrypt.hash(code, 12);
            await prisma.user.update({ where: { id: existing.id }, data: { recoveryCodeHash: hash } });
            console.log(`Código de recuperação gerado: ${code}`);
        } else {
            console.log('Código de recuperação já existe (não foi exibido)');
        }
    } else {
        const passwordHash = await bcrypt.hash(password, 12);
        const recoveryCode = generateRecoveryCode();
        const recoveryCodeHash = await bcrypt.hash(recoveryCode, 12);
        await prisma.user.create({ data: { username, passwordHash, recoveryCodeHash } });
        console.log(`Usuário ${username} criado`);
        console.log(`Senha inicial: ${password}`);
        console.log(`Código de recuperação: ${recoveryCode}`);
    }

    for (const name of defaultServices) {
        const exists = await prisma.product.findFirst({ where: { name, isService: true } });
        if (exists) continue;
        await prisma.product.create({
            data: {
                name,
                category: 'Serviço',
                costPrice: 0,
                salePrice: 0,
                stock: 0,
                isService: true,
            },
        });
        console.log(`Serviço criado: ${name}`);
    }
}

main()
    .catch((e) => { console.error(e); process.exit(1); })
    .finally(async () => { await prisma.$disconnect(); });