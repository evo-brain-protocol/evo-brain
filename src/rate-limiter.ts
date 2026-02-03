import { IRateLimiter } from './types';

export class TokenBucketRateLimiter implements IRateLimiter {
    private tokens: number;
    private maxTokens: number;
    private refillRate: number; // Tokens per second
    private lastRefill: number;

    // Concurrency
    private activeRequests: number = 0;
    private maxConcurrency: number;

    constructor(maxTokens: number = 10000, refillRate: number = 100, maxConcurrency: number = 5) {
        this.tokens = maxTokens;
        this.maxTokens = maxTokens;
        this.refillRate = refillRate;
        this.lastRefill = Date.now();
        this.maxConcurrency = maxConcurrency;
    }

    async acquire(cost: number = 1): Promise<void> {
        // 1. Concurrency Check
        while (this.activeRequests >= this.maxConcurrency) {
            await new Promise(resolve => setTimeout(resolve, 100));
        }

        this.activeRequests++;

        // 2. Token Check
        await this.waitForTokens(cost);

        // Take tokens
        this.tokens -= cost;
    }

    reportUsage(actualTokensUsed: number): void {
        this.activeRequests = Math.max(0, this.activeRequests - 1);
        // We typically "reserved" some tokens. If usage was different, we could adjust.
        // For now, simpler to just release the concurrency slot.
    }

    private async waitForTokens(cost: number): Promise<void> {
        this.refill();

        while (this.tokens < cost) {
            const timeToWait = ((cost - this.tokens) / this.refillRate) * 1000;
            // Wait, but cap individual waits to check repeatedly
            await new Promise(resolve => setTimeout(resolve, Math.min(timeToWait, 1000)));
            this.refill();
        }
    }

    private refill() {
        const now = Date.now();
        const elapsedSeconds = (now - this.lastRefill) / 1000;

        if (elapsedSeconds > 0.1) {
            const newTokens = elapsedSeconds * this.refillRate;
            this.tokens = Math.min(this.maxTokens, this.tokens + newTokens);
            this.lastRefill = now;
        }
    }
}
