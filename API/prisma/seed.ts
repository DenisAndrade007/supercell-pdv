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
        return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const recoveryCode = generateRecoveryCode();
    const recoveryCodeHash = await bcrypt.hash(recoveryCode, 12);

    await prisma.user.create({
        data: { username, passwordHash, recoveryCodeHash },
    });

    console.log(`Usuário ${username} criado`);
    console.log(`Senha inicial: ${password}`);
    console.log(`Código de recuperação: ${recoveryCode}`);
    console.log('GUARDE ESTE CÓDIGO IMPRESSO. Ele será usado se esquecerem a senha.');
}

main()
    .catch((e) => { console.error(e); process.exit(1); })
    .finally(async () => { await prisma.$disconnect(); });