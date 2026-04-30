#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const index_js_1 = require("@modelcontextprotocol/sdk/server/index.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/server/stdio.js");
const sse_js_1 = require("@modelcontextprotocol/sdk/server/sse.js");
const types_js_1 = require("@modelcontextprotocol/sdk/types.js");
const http_1 = __importDefault(require("http"));
const url_1 = require("url");
// API Configuration
const API_BASE = process.env.RWAPIPE_API_URL || 'https://rwapipe.com/api';
const API_KEY = process.env.RWAPIPE_API_KEY || '';
const JWT_TOKEN = process.env.RWAPIPE_JWT_TOKEN || '';
const PORT = parseInt(process.env.MCP_PORT || '3001', 10);
const MODE = process.env.MCP_MODE || 'stdio'; // 'stdio' or 'sse'
// Tool definitions
const tools = [
    {
        name: 'get_rwa_tokens',
        description: 'Query the catalog of tracked tokenized real-world assets (RWAs) with constraints. Returns live TVL, APY, holders, regulatory metadata. Designed for AI agents that need to find tokens matching specific allocation/compliance criteria — e.g. "US-treasury tokens with KYC=false and APY≥4% on Ethereum or Base, sorted by TVL."',
        inputSchema: {
            type: 'object',
            properties: {
                chain: {
                    type: 'string',
                    description: 'Filter by blockchain (ethereum, base, arbitrum, solana, polygon, optimism, avalanche, stellar, etc.)',
                },
                category: {
                    type: 'string',
                    description: 'Asset class. Common values: us-treasury, money-market, private-credit, structured-credit, real-estate, gold, equity, corporate-bond, non-us-debt, stablecoin',
                },
                issuer: {
                    type: 'string',
                    description: 'Filter by issuer name (BlackRock, Ondo, Hashnote, Securitize, Backed, Centrifuge, etc.)',
                },
                search: {
                    type: 'string',
                    description: 'Search by token name or symbol',
                },
                minTvl: {
                    type: 'number',
                    description: 'Minimum TVL in USD',
                },
                maxTvl: {
                    type: 'number',
                    description: 'Maximum TVL in USD',
                },
                hasApy: {
                    type: 'boolean',
                    description: 'Only tokens with APY > 0 (yield-bearing)',
                },
                excludeStablecoins: {
                    type: 'boolean',
                    description: 'Exclude stablecoin category',
                },
                kycRequired: {
                    type: 'boolean',
                    description: 'Filter by KYC requirement. true = KYC mandatory before holding. false = permissionless. Useful for permissionless DeFi composition.',
                },
                accreditedOnly: {
                    type: 'boolean',
                    description: 'true = only accredited/qualified investors. false = open to retail. Maps to RegD-506c / MiFID professional client gating.',
                },
                audited: {
                    type: 'boolean',
                    description: 'true = smart contract has been audited by a known auditor (OpenZeppelin, Trail of Bits, etc.)',
                },
                redeemable: {
                    type: 'boolean',
                    description: 'true = on-chain redemption mechanism exists (timing != "none"). Critical for treasury allocators that need exit guarantees.',
                },
                transferable: {
                    type: 'boolean',
                    description: 'true = freely transferable on-chain. false = transfer-restricted (whitelist or compliance-only). Determines DeFi composability.',
                },
                hasAttestation: {
                    type: 'boolean',
                    description: 'true = published proof-of-reserves / proof-of-attestation URL on file. Useful for trust filtering.',
                },
                jurisdiction: {
                    type: 'string',
                    description: 'Issuer jurisdiction code (US, EU, GB, BVI, KY, JE, LU, etc.)',
                },
                custodianType: {
                    type: 'string',
                    description: 'Custody model: "qualified" (BNY/State Street), "self-custody", "omnibus", "trust", "n/a"',
                },
                distributionType: {
                    type: 'string',
                    enum: ['native', 'represented'],
                    description: '"native" = token issued on this chain. "represented" = bridged/wrapped from another chain.',
                },
                platform: {
                    type: 'string',
                    description: 'Issuance platform (Securitize, Centrifuge, Allium, Tokeny, etc.)',
                },
                fundDomicile: {
                    type: 'string',
                    description: 'Fund domicile country/region for institutional structures',
                },
                eligibleInvestors: {
                    type: 'string',
                    description: 'Target investor designation (institutional, qualified, accredited, retail)',
                },
                maxManagementFee: {
                    type: 'number',
                    description: 'Cap on management fee (annualized %)',
                },
                maxMinInvestment: {
                    type: 'number',
                    description: 'Cap on minimum subscription size in USD',
                },
                sortBy: {
                    type: 'string',
                    description: 'Sort field',
                    enum: ['tvl', 'apy', 'name', 'symbol', 'holders'],
                },
                order: {
                    type: 'string',
                    description: 'Sort order',
                    enum: ['asc', 'desc'],
                },
                limit: {
                    type: 'number',
                    description: 'Max results (default: 100, max: 500)',
                },
            },
        },
    },
    {
        name: 'get_token_details',
        description: 'Get detailed information about a specific RWA token including total supply and APY',
        inputSchema: {
            type: 'object',
            properties: {
                address: {
                    type: 'string',
                    description: 'Token contract address (e.g., 0x7712c34205737192402172409a8f7ccef8aa2aec for BUIDL)',
                },
            },
            required: ['address'],
        },
    },
    {
        name: 'get_token_transfers',
        description: 'Get recent transfers for a specific RWA token',
        inputSchema: {
            type: 'object',
            properties: {
                address: {
                    type: 'string',
                    description: 'Token contract address',
                },
                limit: {
                    type: 'number',
                    description: 'Maximum number of transfers to return (default: 20, max: 100)',
                },
            },
            required: ['address'],
        },
    },
    {
        name: 'get_token_holders',
        description: 'Get top holders of a specific RWA token sorted by balance',
        inputSchema: {
            type: 'object',
            properties: {
                address: {
                    type: 'string',
                    description: 'Token contract address',
                },
                limit: {
                    type: 'number',
                    description: 'Maximum number of holders to return (default: 20, max: 100)',
                },
            },
            required: ['address'],
        },
    },
    {
        name: 'get_holder_balance',
        description: 'Get the balance of a specific holder for an RWA token',
        inputSchema: {
            type: 'object',
            properties: {
                token_address: {
                    type: 'string',
                    description: 'Token contract address',
                },
                holder_address: {
                    type: 'string',
                    description: 'Holder wallet address',
                },
            },
            required: ['token_address', 'holder_address'],
        },
    },
    {
        name: 'get_wallet_portfolio',
        description: '[Pro tier] Get all RWA holdings for a wallet address across all supported chains. Free keys receive 401 with upgrade URL.',
        inputSchema: {
            type: 'object',
            properties: {
                wallet: {
                    type: 'string',
                    description: 'Wallet address to check (e.g., 0x...)',
                },
            },
            required: ['wallet'],
        },
    },
    {
        name: 'get_rwa_market',
        description: 'Get market overview with total TVL, average APY, and all token statistics. Supports filtering.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: {
                    type: 'string',
                    description: 'Filter by blockchain',
                },
                category: {
                    type: 'string',
                    description: 'Filter by category (us-treasury, stablecoin, etc.)',
                },
                issuer: {
                    type: 'string',
                    description: 'Filter by issuer name',
                },
                excludeStablecoins: {
                    type: 'boolean',
                    description: 'Exclude stablecoin category',
                },
                minTvl: {
                    type: 'number',
                    description: 'Minimum TVL per token',
                },
            },
        },
    },
    {
        name: 'get_tvl_history',
        description: 'Get historical TVL (Total Value Locked) data. Can filter by chain and specify time period.',
        inputSchema: {
            type: 'object',
            properties: {
                days: {
                    type: 'number',
                    description: 'Number of days of history to return (default: 30, max: 365)',
                },
                chain: {
                    type: 'string',
                    description: 'Filter by specific chain (optional)',
                    enum: ['ethereum', 'arbitrum', 'avalanche', 'base', 'bsc', 'celo', 'linea', 'mantle', 'optimism', 'polygon', 'zksync', 'solana', 'sui', 'aptos', 'near', 'ton', 'tron', 'stellar', 'xrpl', 'algorand', 'hedera', 'sei', 'fraxtal', 'ink', 'plume'],
                },
            },
        },
    },
    {
        name: 'get_tvl_by_chain',
        description: 'Get current TVL breakdown by blockchain with 24h and 7d change percentages',
        inputSchema: {
            type: 'object',
            properties: {},
        },
    },
    {
        name: 'get_tvl_by_category',
        description: 'Get TVL breakdown by token category (stablecoin, us-treasury, private-credit, etc.) with 24h/7d changes and top 3 tokens per category',
        inputSchema: {
            type: 'object',
            properties: {
                excludeStablecoins: {
                    type: 'boolean',
                    description: 'Exclude stablecoin category from results',
                },
            },
        },
    },
    {
        name: 'get_tvl_by_issuer',
        description: 'Get TVL breakdown by token issuer (Tether, Circle, BlackRock, etc.) with chains, categories, and 24h/7d changes',
        inputSchema: {
            type: 'object',
            properties: {
                excludeStablecoins: {
                    type: 'boolean',
                    description: 'Exclude stablecoin-only issuers',
                },
                minTvl: {
                    type: 'number',
                    description: 'Minimum TVL to include issuer',
                },
            },
        },
    },
    {
        name: 'get_cross_chain_tvl',
        description: 'Get TVL for each token symbol aggregated across all chains. Shows total USDT, USDC, BUIDL TVL regardless of chain, with breakdown per chain.',
        inputSchema: {
            type: 'object',
            properties: {
                excludeStablecoins: {
                    type: 'boolean',
                    description: 'Exclude stablecoin tokens',
                },
                minTvl: {
                    type: 'number',
                    description: 'Minimum TVL to include token',
                },
                category: {
                    type: 'string',
                    description: 'Filter by category',
                },
                issuer: {
                    type: 'string',
                    description: 'Filter by issuer',
                },
            },
        },
    },
    {
        name: 'get_market_stats',
        description: 'Get comprehensive market statistics including total TVL, token count, average APY, and 24h/7d changes',
        inputSchema: {
            type: 'object',
            properties: {},
        },
    },
    {
        name: 'get_token_history',
        description: '[Free: last 7 days] [Pro: full history] Get historical TVL and supply data for a specific token',
        inputSchema: {
            type: 'object',
            properties: {
                chain: {
                    type: 'string',
                    description: 'Blockchain name (e.g., ethereum, base)',
                },
                address: {
                    type: 'string',
                    description: 'Token contract address',
                },
                days: {
                    type: 'number',
                    description: 'Number of days of history (default: 30, max: 365)',
                },
            },
            required: ['chain', 'address'],
        },
    },
    {
        name: 'get_issuers',
        description: 'Get list of all RWA token issuers with aggregated TVL, token counts, and average APY. Sorted by TVL.',
        inputSchema: {
            type: 'object',
            properties: {},
        },
    },
    {
        name: 'get_issuer_details',
        description: 'Get detailed information about a specific issuer including all their tokens',
        inputSchema: {
            type: 'object',
            properties: {
                name: {
                    type: 'string',
                    description: 'Issuer name (e.g., BlackRock, Ondo Finance, Circle)',
                },
            },
            required: ['name'],
        },
    },
    {
        name: 'get_categories',
        description: 'Get list of all RWA token categories (us-treasury, stablecoin, money-market, etc.) with TVL and stats',
        inputSchema: {
            type: 'object',
            properties: {},
        },
    },
    {
        name: 'get_category_details',
        description: 'Get detailed information about a specific category including all tokens in that category',
        inputSchema: {
            type: 'object',
            properties: {
                type: {
                    type: 'string',
                    description: 'Category type',
                    enum: ['us-treasury', 'stablecoin', 'commodity', 'equity', 'non-us-debt', 'corporate-bond', 'private-credit', 'money-market', 'structured-credit', 'real-estate', 'institutional-fund'],
                },
            },
            required: ['type'],
        },
    },
    {
        name: 'get_chains',
        description: 'Get list of all supported blockchains with TVL, token counts, and categories per chain',
        inputSchema: {
            type: 'object',
            properties: {},
        },
    },
    {
        name: 'get_market_trends',
        description: '[Pro tier] Get market trends including TVL changes over 24h and 7d, breakdown by category and chain. Free keys receive 401 with upgrade URL.',
        inputSchema: {
            type: 'object',
            properties: {},
        },
    },
    {
        name: 'get_market_movers',
        description: 'Get top gainers and losers by 24h TVL change. Shows tokens with biggest increases and decreases.',
        inputSchema: {
            type: 'object',
            properties: {
                limit: {
                    type: 'number',
                    description: 'Number of tokens to return in each category (default: 5, max: 20)',
                },
            },
        },
    },
    {
        name: 'get_mint_burn_events',
        description: 'Get recent mint and burn events across all RWA tokens. Shows new token issuance and redemptions.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: {
                    type: 'string',
                    description: 'Filter by blockchain (ethereum, base, arbitrum, etc.)',
                },
                category: {
                    type: 'string',
                    description: 'Filter by token category (us-treasury, stablecoin, etc.)',
                },
                type: {
                    type: 'string',
                    description: 'Filter by event type',
                    enum: ['mint', 'burn'],
                },
                limit: {
                    type: 'number',
                    description: 'Maximum number of events to return (default: 50, max: 200)',
                },
            },
        },
    },
    {
        name: 'get_mint_burn_summary',
        description: 'Get summary statistics for mint and burn activity across the RWA market. Includes daily totals, net flows, and top tokens by mint/burn volume.',
        inputSchema: {
            type: 'object',
            properties: {
                days: {
                    type: 'number',
                    description: 'Number of days to summarize (default: 7, max: 90)',
                },
            },
        },
    },
    {
        name: 'get_risk_score',
        description: 'Get risk assessment and metadata for a specific RWA token. Includes contract audit status, redemption terms, regulatory details, and custody information.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: {
                    type: 'string',
                    description: 'Blockchain name (e.g., ethereum, base)',
                },
                address: {
                    type: 'string',
                    description: 'Token contract address',
                },
            },
            required: ['chain', 'address'],
        },
    },
    {
        name: 'get_token_yields',
        description: 'Get yield/APY data for RWA tokens. Can retrieve yield leaderboard (top yielding tokens) or compare yields across tokens.',
        inputSchema: {
            type: 'object',
            properties: {
                mode: {
                    type: 'string',
                    description: 'Query mode: "leaderboard" for top yields, "comparison" for side-by-side comparison',
                    enum: ['leaderboard', 'comparison'],
                },
                category: {
                    type: 'string',
                    description: 'Filter by category (us-treasury, stablecoin, etc.)',
                },
                limit: {
                    type: 'number',
                    description: 'Number of tokens to return (default: 20)',
                },
            },
        },
    },
    {
        name: 'manage_webhooks',
        description: '[Pro tier] Create, list, or delete webhooks for real-time RWA event notifications. Supports events: transfer.large, mint.detected, burn.detected, supply.change, token.new, price.alert. Free keys receive 401 with upgrade URL.',
        inputSchema: {
            type: 'object',
            properties: {
                action: {
                    type: 'string',
                    description: 'Action to perform',
                    enum: ['create', 'list', 'delete', 'test'],
                },
                webhook_id: {
                    type: 'string',
                    description: 'Webhook ID (required for delete and test actions)',
                },
                url: {
                    type: 'string',
                    description: 'Webhook callback URL (required for create action)',
                },
                events: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Event types to subscribe to (for create action): transfer.large, mint.detected, burn.detected, supply.change, token.new, price.alert',
                },
                filters: {
                    type: 'object',
                    description: 'Optional filters for webhook (chain, category, token address)',
                    properties: {
                        chain: { type: 'string' },
                        category: { type: 'string' },
                        token: { type: 'string' },
                    },
                },
            },
            required: ['action'],
        },
    },
    {
        name: 'get_token_risk_signals',
        description: 'Aggregated risk signals for a single RWA token, optimized for AI-agent decision-making. Composes TVL drift (24h/7d/30d), mint-burn activity, whale-flow anomalies, attestation status, and compliance flags into one structured response with explicit anomaly classifications and human-readable flags. Use this when an agent needs to evaluate "is this token safe to hold/route into right now" — replaces 4-5 separate dashboard queries.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: {
                    type: 'string',
                    description: 'Blockchain name (ethereum, base, arbitrum, etc.)',
                },
                address: {
                    type: 'string',
                    description: 'Token contract address',
                },
            },
            required: ['chain', 'address'],
        },
    },
    {
        name: 'get_market_concentration',
        description: 'Get aggregated holder concentration across all tracked RWA tokens. Returns top-10% holder share and holder count per token, sorted by most concentrated first. Useful for market-wide concentration analysis.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: {
                    type: 'string',
                    description: 'Filter by blockchain (e.g., ethereum, base)',
                },
                min_holders: {
                    type: 'number',
                    description: 'Minimum holder count to include (default: 0)',
                },
            },
        },
    },
    {
        name: 'get_holder_concentration',
        description: '[Pro tier] Get holder concentration analysis for a specific RWA token. Shows distribution of holdings across top wallets, Gini coefficient, and concentration metrics. Free keys receive 401 with upgrade URL.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: {
                    type: 'string',
                    description: 'Blockchain name (e.g., ethereum, base)',
                },
                address: {
                    type: 'string',
                    description: 'Token contract address',
                },
            },
            required: ['chain', 'address'],
        },
    },
    {
        name: 'get_large_transfers',
        description: '[Pro tier] Get recent large transfers (whale movements) for a specific RWA token. Shows transfers above $100k threshold. Free keys receive 401 with upgrade URL.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: {
                    type: 'string',
                    description: 'Blockchain name (e.g., ethereum, base)',
                },
                address: {
                    type: 'string',
                    description: 'Token contract address',
                },
                limit: {
                    type: 'number',
                    description: 'Maximum number of transfers to return (default: 20, max: 100)',
                },
            },
            required: ['chain', 'address'],
        },
    },
    {
        name: 'get_whale_alerts',
        description: 'Get whale-sized RWA transfers (>$50K USD). Filter by chain, category, type (mint/burn/transfer), and time window. Free tier shows 1h delayed data.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: {
                    type: 'string',
                    description: 'Filter by blockchain (e.g., ethereum, base)',
                },
                category: {
                    type: 'string',
                    description: 'Filter by category (e.g., us-treasury, stablecoin)',
                },
                type: {
                    type: 'string',
                    enum: ['all', 'mint', 'burn', 'transfer'],
                    description: 'Filter by alert type (default: all)',
                },
                timeWindow: {
                    type: 'string',
                    enum: ['1h', '6h', '24h', '7d'],
                    description: 'Time window for alerts (default: 24h)',
                },
                minAmountUsd: {
                    type: 'number',
                    description: 'Minimum USD amount filter',
                },
                limit: {
                    type: 'number',
                    description: 'Maximum results (default: 20, max: 100)',
                },
            },
        },
    },
    {
        name: 'get_whale_net_flow',
        description: '[Pro tier] Get whale net flow data showing mint inflows vs burn outflows over time. Useful for charts and trend analysis. Free keys receive 401 with upgrade URL.',
        inputSchema: {
            type: 'object',
            properties: {
                days: {
                    type: 'number',
                    description: 'Number of days of data (default: 1, max: 30)',
                },
                chain: {
                    type: 'string',
                    description: 'Filter by blockchain',
                },
                category: {
                    type: 'string',
                    description: 'Filter by category',
                },
            },
        },
    },
    {
        name: 'compare_treasuries',
        description: 'Compare 2-6 treasury tokens side-by-side. Returns institutional metadata, redemption, custody, regulatory info for each. Pass comma-separated chain:address pairs.',
        inputSchema: {
            type: 'object',
            properties: {
                tokens: { type: 'string', description: 'Comma-separated chain:address pairs, e.g. "ethereum:0x7712...,ethereum:0x96F6..."' },
            },
            required: ['tokens'],
        },
    },
    // ========== Contract Intelligence Tools ==========
    {
        name: 'get_contract_profile',
        description: 'Get the asset control profile for a token — shows upgradeability, admin control, mint/burn/pause/freeze/blacklist capabilities, proxy structure, and scan freshness. Works for all scanned assets.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: { type: 'string', description: 'Blockchain name (e.g., ethereum, polygon, base)' },
                address: { type: 'string', description: 'Token contract address' },
            },
            required: ['chain', 'address'],
        },
    },
    {
        name: 'list_contract_events',
        description: 'List control-changing events for an asset — upgrades, admin changes, ownership transfers, etc.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: { type: 'string', description: 'Blockchain name' },
                address: { type: 'string', description: 'Token contract address' },
                limit: { type: 'number', description: 'Max results (default 50)' },
            },
            required: ['chain', 'address'],
        },
    },
    {
        name: 'list_contract_relations',
        description: 'List control relations for an asset — proxy/implementation addresses, admin accounts, owners, authorities.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: { type: 'string', description: 'Blockchain name' },
                address: { type: 'string', description: 'Token contract address' },
            },
            required: ['chain', 'address'],
        },
    },
    {
        name: 'run_contract_scan',
        description: 'Trigger a contract scan for a specific asset. Supports EVM, Solana, Stellar, XRPL, Tron, Aptos, Sui, Hedera, Algorand, TON, NEAR, and Noble. Requires JWT.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: { type: 'string', description: 'Blockchain name (any supported chain: EVM, solana, stellar, xrpl, tron, aptos, sui, hedera, algorand, ton, near, noble)' },
                address: { type: 'string', description: 'Token contract address' },
            },
            required: ['chain', 'address'],
        },
    },
    {
        name: 'list_contract_profiles',
        description: 'List asset control profiles with optional filters. Useful for finding upgradeable assets, stale scans, or filtering by chain.',
        inputSchema: {
            type: 'object',
            properties: {
                chain: { type: 'string', description: 'Filter by blockchain' },
                chainFamily: { type: 'string', description: 'Filter by chain family (evm, solana, stellar, etc.)' },
                scanStatus: { type: 'string', description: 'Filter by scan status: pending, scanned, partial, failed, manual_only, unsupported' },
                isUpgradeable: { type: 'boolean', description: 'Filter for upgradeable contracts only' },
                limit: { type: 'number', description: 'Max results (default 100)' },
            },
        },
    },
];
// API fetch helper (API key auth for data endpoints)
async function fetchAPI(endpoint) {
    const url = `${API_BASE}${endpoint}`;
    const headers = {};
    if (API_KEY)
        headers['x-api-key'] = API_KEY;
    const response = await fetch(url, { headers });
    if (!response.ok) {
        throw new Error(`API error: ${response.status} ${response.statusText}`);
    }
    return response.json();
}
// JWT-authenticated fetch for Decision Engine & Treasury Router
async function fetchAuthAPI(endpoint, options) {
    if (!JWT_TOKEN) {
        throw new Error('JWT token required. Set RWAPIPE_JWT_TOKEN environment variable. Get a token via POST /auth/login with email & password.');
    }
    const url = `${API_BASE}${endpoint}`;
    const headers = {
        'Authorization': `Bearer ${JWT_TOKEN}`,
        'Content-Type': 'application/json',
    };
    const response = await fetch(url, {
        method: options?.method || 'GET',
        headers,
        body: options?.body ? JSON.stringify(options.body) : undefined,
    });
    if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`API error: ${response.status} ${response.statusText}${text ? ' — ' + text : ''}`);
    }
    if (response.status === 204)
        return { success: true };
    return response.json();
}
// Create server instance
function createServer() {
    const server = new index_js_1.Server({
        name: 'rwapipe-mcp',
        version: '0.5.0',
    }, {
        capabilities: {
            tools: {},
        },
    });
    // List tools handler
    server.setRequestHandler(types_js_1.ListToolsRequestSchema, async () => {
        return { tools };
    });
    // Call tool handler
    server.setRequestHandler(types_js_1.CallToolRequestSchema, async (request) => {
        const { name, arguments: args } = request.params;
        try {
            switch (name) {
                case 'get_rwa_tokens': {
                    const params = new URLSearchParams();
                    if (args?.chain)
                        params.set('chain', args.chain);
                    if (args?.category)
                        params.set('category', args.category);
                    if (args?.issuer)
                        params.set('issuer', args.issuer);
                    if (args?.search)
                        params.set('search', args.search);
                    if (args?.minTvl)
                        params.set('minTvl', String(args.minTvl));
                    if (args?.maxTvl)
                        params.set('maxTvl', String(args.maxTvl));
                    if (args?.hasApy)
                        params.set('hasApy', 'true');
                    if (args?.excludeStablecoins)
                        params.set('excludeStablecoins', 'true');
                    // Compliance / regulatory constraint filters
                    if (typeof args?.kycRequired === 'boolean')
                        params.set('kycRequired', String(args.kycRequired));
                    if (typeof args?.accreditedOnly === 'boolean')
                        params.set('accreditedOnly', String(args.accreditedOnly));
                    if (typeof args?.audited === 'boolean')
                        params.set('audited', String(args.audited));
                    if (typeof args?.redeemable === 'boolean')
                        params.set('redeemable', String(args.redeemable));
                    if (typeof args?.transferable === 'boolean')
                        params.set('transferable', String(args.transferable));
                    if (typeof args?.hasAttestation === 'boolean')
                        params.set('hasAttestation', String(args.hasAttestation));
                    if (args?.jurisdiction)
                        params.set('jurisdiction', args.jurisdiction);
                    if (args?.custodianType)
                        params.set('custodianType', args.custodianType);
                    if (args?.distributionType)
                        params.set('distributionType', args.distributionType);
                    if (args?.platform)
                        params.set('platform', args.platform);
                    if (args?.fundDomicile)
                        params.set('fundDomicile', args.fundDomicile);
                    if (args?.eligibleInvestors)
                        params.set('eligibleInvestors', args.eligibleInvestors);
                    if (typeof args?.maxManagementFee === 'number')
                        params.set('maxManagementFee', String(args.maxManagementFee));
                    if (typeof args?.maxMinInvestment === 'number')
                        params.set('maxMinInvestment', String(args.maxMinInvestment));
                    if (args?.sortBy)
                        params.set('sortBy', args.sortBy);
                    if (args?.order)
                        params.set('order', args.order);
                    if (args?.limit)
                        params.set('limit', String(args.limit));
                    const query = params.toString() ? `?${params.toString()}` : '';
                    const data = await fetchAPI(`/tokens${query}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_token_details': {
                    const address = args?.address;
                    if (!address)
                        throw new Error('address is required');
                    const data = await fetchAPI(`/tokens/${address}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_token_transfers': {
                    const address = args?.address;
                    const limit = args?.limit || 20;
                    if (!address)
                        throw new Error('address is required');
                    const data = await fetchAPI(`/tokens/${address}/transfers?limit=${limit}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_token_holders': {
                    const address = args?.address;
                    const limit = args?.limit || 20;
                    if (!address)
                        throw new Error('address is required');
                    const data = await fetchAPI(`/tokens/${address}/holders?limit=${limit}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_holder_balance': {
                    const tokenAddress = args?.token_address;
                    const holderAddress = args?.holder_address;
                    if (!tokenAddress || !holderAddress) {
                        throw new Error('token_address and holder_address are required');
                    }
                    const data = await fetchAPI(`/tokens/${tokenAddress}/balance/${holderAddress}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_wallet_portfolio': {
                    const wallet = args?.wallet;
                    if (!wallet)
                        throw new Error('wallet is required');
                    const data = await fetchAPI(`/portfolio/${wallet}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_rwa_market': {
                    const params = new URLSearchParams();
                    if (args?.chain)
                        params.set('chain', args.chain);
                    if (args?.category)
                        params.set('category', args.category);
                    if (args?.issuer)
                        params.set('issuer', args.issuer);
                    if (args?.excludeStablecoins)
                        params.set('excludeStablecoins', 'true');
                    if (args?.minTvl)
                        params.set('minTvl', String(args.minTvl));
                    const query = params.toString() ? `?${params.toString()}` : '';
                    const data = await fetchAPI(`/market${query}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_tvl_history': {
                    const params = new URLSearchParams();
                    if (args?.days)
                        params.set('days', String(args.days));
                    if (args?.chain)
                        params.set('chain', args.chain);
                    const query = params.toString() ? `?${params.toString()}` : '';
                    const data = await fetchAPI(`/tvl/history${query}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_tvl_by_chain': {
                    const data = await fetchAPI('/tvl/chains');
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_tvl_by_category': {
                    const params = new URLSearchParams();
                    if (args?.excludeStablecoins)
                        params.set('excludeStablecoins', 'true');
                    const query = params.toString() ? `?${params.toString()}` : '';
                    const data = await fetchAPI(`/tvl/categories${query}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_tvl_by_issuer': {
                    const params = new URLSearchParams();
                    if (args?.excludeStablecoins)
                        params.set('excludeStablecoins', 'true');
                    if (args?.minTvl)
                        params.set('minTvl', String(args.minTvl));
                    const query = params.toString() ? `?${params.toString()}` : '';
                    const data = await fetchAPI(`/tvl/issuers${query}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_cross_chain_tvl': {
                    const params = new URLSearchParams();
                    if (args?.excludeStablecoins)
                        params.set('excludeStablecoins', 'true');
                    if (args?.minTvl)
                        params.set('minTvl', String(args.minTvl));
                    if (args?.category)
                        params.set('category', args.category);
                    if (args?.issuer)
                        params.set('issuer', args.issuer);
                    const query = params.toString() ? `?${params.toString()}` : '';
                    const data = await fetchAPI(`/tvl/tokens${query}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_market_stats': {
                    const data = await fetchAPI('/stats');
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_token_history': {
                    const chain = args?.chain;
                    const address = args?.address;
                    const days = args?.days || 30;
                    if (!chain || !address) {
                        throw new Error('chain and address are required');
                    }
                    const data = await fetchAPI(`/tokens/${chain}/${address}/history?days=${days}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_issuers': {
                    const data = await fetchAPI('/issuers');
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_issuer_details': {
                    const name = args?.name;
                    if (!name)
                        throw new Error('name is required');
                    const data = await fetchAPI(`/issuers/${encodeURIComponent(name)}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_categories': {
                    const data = await fetchAPI('/categories');
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_category_details': {
                    const type = args?.type;
                    if (!type)
                        throw new Error('type is required');
                    const data = await fetchAPI(`/categories/${type}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_chains': {
                    const data = await fetchAPI('/chains');
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_market_trends': {
                    const data = await fetchAPI('/market/trends');
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_market_movers': {
                    const limit = args?.limit || 5;
                    const data = await fetchAPI(`/market/movers?limit=${limit}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_mint_burn_events': {
                    const params = new URLSearchParams();
                    if (args?.chain)
                        params.set('chain', args.chain);
                    if (args?.category)
                        params.set('category', args.category);
                    if (args?.type)
                        params.set('type', args.type);
                    if (args?.limit)
                        params.set('limit', String(args.limit));
                    const query = params.toString() ? `?${params.toString()}` : '';
                    const data = await fetchAPI(`/market/mints-burns${query}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_mint_burn_summary': {
                    const days = args?.days || 7;
                    const data = await fetchAPI(`/market/mints-burns/summary?days=${days}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_risk_score': {
                    const chain = args?.chain;
                    const address = args?.address;
                    if (!chain || !address) {
                        throw new Error('chain and address are required');
                    }
                    const data = await fetchAPI(`/tokens/${chain}/${address}/risk`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_token_yields': {
                    const mode = args?.mode || 'leaderboard';
                    const params = new URLSearchParams();
                    if (args?.category)
                        params.set('category', args.category);
                    if (args?.limit)
                        params.set('limit', String(args.limit));
                    const query = params.toString() ? `?${params.toString()}` : '';
                    const endpoint = mode === 'comparison' ? '/market/yield-comparison' : '/market/yield-leaderboard';
                    const data = await fetchAPI(`${endpoint}${query}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'manage_webhooks': {
                    const action = args?.action;
                    if (!action)
                        throw new Error('action is required');
                    let data;
                    switch (action) {
                        case 'list': {
                            data = await fetchAPI('/webhooks');
                            break;
                        }
                        case 'create': {
                            const webhookUrl = args?.url;
                            const events = args?.events;
                            if (!webhookUrl)
                                throw new Error('url is required for create action');
                            if (!events || events.length === 0)
                                throw new Error('events array is required for create action');
                            const body = {
                                url: webhookUrl,
                                events,
                                filters: args?.filters || {},
                            };
                            const whHeaders = { 'Content-Type': 'application/json' };
                            if (API_KEY)
                                whHeaders['x-api-key'] = API_KEY;
                            const response = await fetch(`${API_BASE}/webhooks`, {
                                method: 'POST',
                                headers: whHeaders,
                                body: JSON.stringify(body),
                            });
                            if (!response.ok) {
                                throw new Error(`API error: ${response.status} ${response.statusText}`);
                            }
                            data = await response.json();
                            break;
                        }
                        case 'delete': {
                            const webhookId = args?.webhook_id;
                            if (!webhookId)
                                throw new Error('webhook_id is required for delete action');
                            const delHeaders = {};
                            if (API_KEY)
                                delHeaders['x-api-key'] = API_KEY;
                            const response = await fetch(`${API_BASE}/webhooks/${webhookId}`, {
                                method: 'DELETE',
                                headers: delHeaders,
                            });
                            if (!response.ok) {
                                throw new Error(`API error: ${response.status} ${response.statusText}`);
                            }
                            data = await response.json();
                            break;
                        }
                        case 'test': {
                            const webhookId = args?.webhook_id;
                            if (!webhookId)
                                throw new Error('webhook_id is required for test action');
                            const testHeaders = {};
                            if (API_KEY)
                                testHeaders['x-api-key'] = API_KEY;
                            const response = await fetch(`${API_BASE}/webhooks/${webhookId}/test`, {
                                method: 'POST',
                                headers: testHeaders,
                            });
                            if (!response.ok) {
                                throw new Error(`API error: ${response.status} ${response.statusText}`);
                            }
                            data = await response.json();
                            break;
                        }
                        default:
                            throw new Error(`Unknown webhook action: ${action}. Use: create, list, delete, test`);
                    }
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_token_risk_signals': {
                    const chain = args?.chain;
                    const address = args?.address;
                    if (!chain || !address) {
                        throw new Error('chain and address are required');
                    }
                    const data = await fetchAPI(`/tokens/${chain}/${address}/risk-signals`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_market_concentration': {
                    const params = new URLSearchParams();
                    if (args?.chain)
                        params.set('chain', args.chain);
                    if (args?.min_holders)
                        params.set('min_holders', String(args.min_holders));
                    const query = params.toString() ? `?${params.toString()}` : '';
                    const data = await fetchAPI(`/market/concentration${query}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_holder_concentration': {
                    const chain = args?.chain;
                    const address = args?.address;
                    if (!chain || !address) {
                        throw new Error('chain and address are required');
                    }
                    const data = await fetchAPI(`/tokens/${chain}/${address}/concentration`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_large_transfers': {
                    const chain = args?.chain;
                    const address = args?.address;
                    const limit = args?.limit || 20;
                    if (!chain || !address) {
                        throw new Error('chain and address are required');
                    }
                    const data = await fetchAPI(`/tokens/${chain}/${address}/whale-movements?limit=${limit}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_whale_alerts': {
                    const params = new URLSearchParams();
                    if (args?.chain)
                        params.set('chain', args.chain);
                    if (args?.category)
                        params.set('category', args.category);
                    if (args?.type)
                        params.set('type', args.type);
                    if (args?.timeWindow)
                        params.set('timeWindow', args.timeWindow);
                    if (args?.minAmountUsd)
                        params.set('minAmountUsd', String(args.minAmountUsd));
                    if (args?.limit)
                        params.set('limit', String(args.limit));
                    const query = params.toString() ? `?${params.toString()}` : '';
                    const data = await fetchAPI(`/whale-alerts${query}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                case 'get_whale_net_flow': {
                    const params = new URLSearchParams();
                    if (args?.days)
                        params.set('days', String(args.days));
                    if (args?.chain)
                        params.set('chain', args.chain);
                    if (args?.category)
                        params.set('category', args.category);
                    const query = params.toString() ? `?${params.toString()}` : '';
                    const data = await fetchAPI(`/whale-alerts/net-flow${query}`);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(data, null, 2),
                            },
                        ],
                    };
                }
                // ========== Contract Intelligence Handlers ==========
                case 'get_contract_profile': {
                    const chain = args?.chain;
                    const address = args?.address;
                    if (!chain || !address)
                        throw new Error('Chain and address required');
                    const data = await fetchAPI(`/contract-intelligence/${chain}/${address}`);
                    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
                }
                case 'list_contract_events': {
                    const chain = args?.chain;
                    const address = args?.address;
                    if (!chain || !address)
                        throw new Error('Chain and address required');
                    const limit = args?.limit ? `?limit=${args.limit}` : '';
                    const data = await fetchAPI(`/contract-intelligence/${chain}/${address}/events${limit}`);
                    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
                }
                case 'list_contract_relations': {
                    const chain = args?.chain;
                    const address = args?.address;
                    if (!chain || !address)
                        throw new Error('Chain and address required');
                    const data = await fetchAPI(`/contract-intelligence/${chain}/${address}/relations`);
                    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
                }
                case 'run_contract_scan': {
                    const chain = args?.chain;
                    const address = args?.address;
                    if (!chain || !address)
                        throw new Error('Chain and address required');
                    const data = await fetchAuthAPI(`/contract-intelligence/${chain}/${address}/scan`, { method: 'POST' });
                    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
                }
                case 'list_contract_profiles': {
                    const params = new URLSearchParams();
                    if (args?.chain)
                        params.set('chain', args.chain);
                    if (args?.chainFamily)
                        params.set('chainFamily', args.chainFamily);
                    if (args?.scanStatus)
                        params.set('scanStatus', args.scanStatus);
                    if (args?.isUpgradeable !== undefined)
                        params.set('isUpgradeable', String(args.isUpgradeable));
                    if (args?.limit)
                        params.set('limit', String(args.limit));
                    const data = await fetchAPI(`/contract-intelligence?${params}`);
                    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
                }
                case 'compare_treasuries': {
                    const tokens = args?.tokens;
                    if (!tokens)
                        throw new Error('tokens param required (comma-separated chain:address pairs)');
                    const data = await fetchAPI(`/treasuries/compare?tokens=${encodeURIComponent(tokens)}`);
                    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
                }
                default:
                    throw new Error(`Unknown tool: ${name}`);
            }
        }
        catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            return {
                content: [
                    {
                        type: 'text',
                        text: `Error: ${errorMessage}`,
                    },
                ],
                isError: true,
            };
        }
    });
    return server;
}
// SSE Server for hosted mode
async function startSSEServer() {
    const transports = new Map();
    const httpServer = http_1.default.createServer(async (req, res) => {
        const url = new url_1.URL(req.url || '/', `http://${req.headers.host}`);
        // CORS headers
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
        }
        // Health check
        if (url.pathname === '/health') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 'ok', mode: 'sse', version: '0.5.0' }));
            return;
        }
        // SSE endpoint for new connections
        if (url.pathname === '/sse' && req.method === 'GET') {
            console.log('New SSE connection');
            const transport = new sse_js_1.SSEServerTransport('/message', res);
            const server = createServer();
            transports.set(transport.sessionId, transport);
            res.on('close', () => {
                console.log(`SSE connection closed: ${transport.sessionId}`);
                transports.delete(transport.sessionId);
            });
            await server.connect(transport);
            return;
        }
        // Message endpoint for POST requests
        if (url.pathname === '/message' && req.method === 'POST') {
            const sessionId = url.searchParams.get('sessionId');
            if (!sessionId) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'sessionId required' }));
                return;
            }
            const transport = transports.get(sessionId);
            if (!transport) {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Session not found' }));
                return;
            }
            let body = '';
            req.on('data', chunk => { body += chunk; });
            req.on('end', async () => {
                try {
                    await transport.handlePostMessage(req, res, body);
                }
                catch (error) {
                    console.error('Error handling message:', error);
                    if (!res.headersSent) {
                        res.writeHead(500, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ error: 'Internal server error' }));
                    }
                }
            });
            return;
        }
        // Info endpoint
        if (url.pathname === '/' || url.pathname === '/info') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                name: 'rwapipe-mcp',
                version: '0.5.0',
                description: 'RWA Pipe MCP Server - Connect AI agents to Real World Asset data',
                endpoints: {
                    sse: '/sse',
                    message: '/message',
                    health: '/health',
                },
                tools: tools.map(t => ({ name: t.name, description: t.description })),
                documentation: 'https://rwapipe.com/mcp/',
            }));
            return;
        }
        // 404 for unknown routes
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not found' }));
    });
    httpServer.listen(PORT, () => {
        console.log(`RWA Pipe MCP Server (SSE) running on port ${PORT}`);
        console.log(`Connect via: http://localhost:${PORT}/sse`);
    });
}
// Start server based on mode
async function main() {
    if (MODE === 'sse') {
        await startSSEServer();
    }
    else {
        // Default stdio mode for local use
        const server = createServer();
        const transport = new stdio_js_1.StdioServerTransport();
        await server.connect(transport);
        console.error('RWA Pipe MCP Server running on stdio');
    }
}
main().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
});
