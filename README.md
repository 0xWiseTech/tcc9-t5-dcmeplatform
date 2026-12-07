# FundBridge

FundBridge is a decentralized crowdfunding platform built around
milestone-based escrow. Campaign funds are held by a Solidity smart
contract and released to the creator after milestone approval.

The current deployment targets Ethereum Sepolia testnet.

## Features

- Create crowdfunding campaigns.
- Configure funding goals and deadlines.
- Define milestone descriptions, deadlines and allocations.
- Contribute ETH from multiple wallets.
- Submit milestone evidence.
- Vote on submitted milestones using contribution-weighted voting.
- Release approved milestone funds.
- Claim eligible refunds after campaign or milestone failure.
- View campaign activity and contributor information.

## Technology

- Frontend: Next.js, React and TypeScript.
- Smart contracts: Solidity and Foundry.
- Backend: Node.js, Express and TypeScript.
- Database: PostgreSQL with Prisma.
- Blockchain integration: ethers.js.
- Test network: Ethereum Sepolia.

## Smart Contract

Network: Ethereum Sepolia
Chain ID: 11155111
Contract: 0x28e59d7A9022C03D6576E354f9Fca333de7b0CD7

Contract source:
`contracts/src/crowdfundingescrow.sol`

The existing deployed contract is used by the application.
Do not deploy a replacement contract as part of routine frontend
or backend updates.

## Project Structure

```text
app/                 Next.js application routes
components/          Frontend components
context/             Wallet context
public/images/       Application images
contracts/           Solidity contracts and Foundry tests
backend/src/          Express API and blockchain services
backend/prisma/       Prisma database schema
backend/scripts/      Blockchain indexer and worker scripts
backend/test/         Backend tests
```

## Requirements

- Node.js 24.x
- npm
- Foundry
- PostgreSQL database
- Ethereum Sepolia RPC endpoint
- Sepolia ETH for test transactions

## Local Development

### 1. Frontend

From the project root:

```bash
npm install
cp .env.example .env.local
npm run dev
```

Frontend: http://localhost:3000

### 2. Backend

In a separate terminal:

```bash
cd backend
npm install
cp .env.example .env
npx prisma generate --schema prisma/schema.prisma
npm run dev
```

Backend: http://localhost:3001

### 3. Blockchain indexer

In another terminal:

```bash
cd backend
npm run blockchain:watch
```

Keep this worker running during local development. It reads
confirmed contract events and projects campaign information
into PostgreSQL.

The indexer uses saved checkpoints and configured confirmation
depth to synchronize events.

## Environment Variables

### Frontend

`NEXT_PUBLIC_API_BASE_URL`

The base URL of the FundBridge backend API.

### Backend

- `PORT`: API server port.
- `NODE_ENV`: Application environment.
- `CORS_ORIGINS`: Allowed frontend origins, comma-separated.
- `DATABASE_URL`: PostgreSQL connection string.
- `SEPOLIA_RPC_URL`: Sepolia JSON-RPC endpoint.
- `CHAIN_ID`: Expected chain ID; 11155111 for Sepolia.
- `CONTRACT_ADDRESS`: Deployed crowdfunding contract.
- `DEPLOYMENT_BLOCK`: Contract deployment block.
- `INDEXER_CONFIRMATIONS`: Required confirmation depth.
- `INDEXER_POLL_INTERVAL_MS`: Indexer polling interval.
- `INDEXER_CHUNK_SIZE`: Maximum blocks requested per RPC range.
- `INDEXER_CONCURRENCY`: Concurrent indexer ranges.
- `API_RATE_LIMIT_WINDOW_MS`: API rate-limit window.
- `API_RATE_LIMIT_MAX`: Maximum API requests per window.

Never commit actual environment files, database URLs,
private keys or RPC credentials.

## Testing

### Solidity

```bash
cd contracts
forge test -vv
```

### Backend

```bash
cd backend
npm test
npm run build
```

### Frontend

From the project root:

```bash
npm run build
```

## Deployment Overview

### Frontend — Vercel

Use the project root as the frontend root directory.

Build command:

```bash
npm run build
```

Configure:

`NEXT_PUBLIC_API_BASE_URL`

Set it to the deployed backend API URL.

### Backend API — Render

Use `backend` as the service root directory.

Build command:

```bash
npm ci && npx prisma generate --schema prisma/schema.prisma && npm run build
```

Start command:

```bash
npm start
```

Configure the backend environment variables in Render.
Set `NODE_ENV=production` and configure `CORS_ORIGINS`
with the actual deployed frontend origin.

### Blockchain Indexer — Render Background Worker

Run the indexer as a separate background worker using the
same backend root directory and environment variables.

Start command:

```bash
npm run blockchain:watch
```

The API service and indexer worker must both be running for
automatic event synchronization and API availability.

## Security Notes

- Never expose private keys or database credentials.
- Use the correct network and contract address.
- Keep the deployed contract address consistent across services.
- Review contract changes and run tests before deployment.
- This project currently targets a test network and has not
  been represented as a formally audited production contract.
