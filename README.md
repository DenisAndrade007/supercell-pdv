# SuperCell — PDV e Controle de Estoque

Sistema de ponto de venda (PDV), controle de estoque, ordens de serviço e fluxo de caixa desenvolvido para a loja **SuperCell**.

## Funcionalidades

- **Dashboard** com vendas do dia, OS abertas, clientes e estoque baixo
- **PDV (Nova Venda)** simplificado para operação rápida
- **Estoque** de produtos e serviços (custo, venda, quantidade)
- **Ordens de Serviço** com cadastro de cliente e consulta por histórico
- **Clientes** com nome, CPF, telefone e endereço
- **Caixa** com abertura, movimentação, fechamento e histórico
- **Relatórios** de vendas, custo e lucro por período
- **Autenticação** com JWT, bcrypt, rate limiting e recuperação de senha

## Stack

| Camada | Tecnologia |
|---|---|
| Backend | Node.js + Express + TypeScript |
| ORM | Prisma 7 |
| Banco | PostgreSQL 16 (Docker) |
| Autenticação | JWT + bcrypt |
| Frontend | HTML + CSS + JavaScript puro |
| Gerenciador | pnpm |

## Estrutura

```text
SuperCell/
├── API/          # Backend (Express, Prisma, PostgreSQL)
└── INTERFACE/    # Frontend (HTML, CSS, JS)