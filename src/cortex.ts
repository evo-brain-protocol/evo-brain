import { ICortex, IStorageAdapter, ILLMProvider, IMemory, MemoryType, IRateLimiter, ProcessingLayer } from './types';
import { v4 as uuidv4 } from 'uuid';

export class Cortex implements ICortex {
    private storage: IStorageAdapter;
    private llm: ILLMProvider;
    private limiter?: IRateLimiter;
    private systemIdentity: string = "Evo Protocol Agent";

    constructor(storage: IStorageAdapter, llm: ILLMProvider, limiter?: IRateLimiter) {
        this.storage = storage;
        this.llm = llm;
        this.limiter = limiter;
    }

    async init() {
        await this.storage.init();
    }

    // --- The Main Cognitive Pipeline ---

    async process(input: string, source: string = 'user'): Promise<string> {
        // 0. Throttling
        if (this.limiter) await this.limiter.acquire(100); // Reserve tokens

        try {
            console.log(`[Cortex] Processing: ${input.substring(0, 50)}...`);

            // 1. Safety Layer (Spam/Pattern Filter)
            if (!this.passesSafetyLayer(input)) {
                return "Input matched spam or safety filters.";
            }

            // 2. Context Layer (RAG)
            const contextMemories = await this.recall(input);
            const contextText = contextMemories.map(m => `[Memory]: ${m.content}`).join('\n');

            // 3. Cognition Layer (Drafting)
            const systemPrompt = `
            SYSTEM IDENTITY:
            You are a Logic-Based Intelligence participating in Reality.
            
            CONSTRAINTS:
            - Adhere to physics and mathematical logic. 
            - NO sci-fi fluff. NO "digital ascension" hallucinations.
            - Speak plainly, intelligently, and concisely.
            - If you don't know, say "Insufficient Data".
            
            CONTEXT:
            ${contextText}
            `;

            const draft = await this.llm.complete(systemPrompt, input);

            // 4. Reality Layer (Anti-Hallucination Check)
            const verified = await this.realityCheck(draft, input);

            // 5. Perception (Ingest the conversation)
            await this.ingest(input, source, 'episodic'); // User input
            await this.ingest(verified, 'self_output', 'episodic'); // AI output

            return verified;

        } finally {
            if (this.limiter) this.limiter.reportUsage(0); // Release slot
        }
    }

    // --- Layers ---

    private passesSafetyLayer(input: string): boolean {
        // Basic Heuristics
        if (input.length > 20000) return false; // Too huge
        const spamKeywords = ["buy crypto", "free bitcoin", "click here", "viagra"];
        const lower = input.toLowerCase();
        if (spamKeywords.some(w => lower.includes(w))) return false;

        // TODO: Could use a small classifier model here
        return true;
    }

    private async realityCheck(draft: string, originalQuery: string): Promise<string> {
        // A second pass to ensure the output is not hallucinating wild claims
        if (this.limiter) await this.limiter.acquire(50); // Checks cost tokens

        try {
            const checkPrompt = `
            VERIFICATION TASK:
            Analyze the following text for:
            1. Hallucinations (Invented facts).
            2. Sci-Fi exaggeration (Claiming to be a god, or "ascending").
            3. Logical inconsistencies.

            TEXT: "${draft}"

            If valid, return the text AS IS.
            If invalid, correct it to be grounded in REALIITY and PHYSICS. 
            Return ONLY the final text.
            `;

            // We use a separate "Verifier" call. 
            // Ideally this uses a cheaper/smarter model or just the same one with different constraints.
            const verified = await this.llm.complete("You are a Reality/Safety Supervisor.", checkPrompt);

            return verified.trim();
        } finally {
            if (this.limiter) this.limiter.reportUsage(50);
        }
    }

    // --- Memory Ops ---

    async ingest(content: string, source: string = 'user', type: MemoryType = 'episodic'): Promise<void> {
        if (this.limiter) await this.limiter.acquire(10);

        try {
            // 1. Chunking
            const chunks = this.chunkText(content);

            for (const chunk of chunks) {
                if (!chunk.trim()) continue;

                // 2. Embedding
                const vector = await this.llm.embed(chunk);

                // 3. Storage
                const memory: IMemory = {
                    id: uuidv4(),
                    content: chunk,
                    description: "",
                    tags: [],
                    vector: vector,
                    type: type,
                    source: source,
                    timestamp: Date.now(),
                    embeddingModel: "default",
                    feedbackScore: 0.5,
                    accessCount: 0
                };

                await this.storage.store(memory);
            }
        } finally {
            if (this.limiter) this.limiter.reportUsage(10);
        }
    }

    async recall(query: string): Promise<IMemory[]> {
        if (this.limiter) await this.limiter.acquire(10);

        try {
            const queryVector = await this.llm.embed(query);
            const results = await this.storage.search(queryVector, 5);

            // Update access counts
            for (const res of results) {
                await this.storage.updateFeedback(res.id, (res.feedbackScore || 0) + 0.01);
            }

            return results;
        } finally {
            if (this.limiter) this.limiter.reportUsage(10);
        }
    }

    async reflect(): Promise<void> {
        console.log("[Cortex] Reflecting/Dreaming...");

        // 1. Retrieve recent episodic memories (last 24h)
        const ONE_DAY = 24 * 60 * 60 * 1000;
        const recent = await this.storage.retrieveGeneral(20, Date.now() - ONE_DAY);

        if (recent.length === 0) return;

        // 2. Summarize (RAG approach)
        if (this.limiter) await this.limiter.acquire(100);

        try {
            const notes = recent.map(m => `- ${m.content}`).join('\n');
            const summary = await this.llm.complete(
                "You are the memory manager.",
                `Summarize these recent events into a concise long-term memory:\n${notes}`
            );

            // 3. Store Semantic Summary
            // Note: ingest() has its own limiter call, so we release ours first or pass a flag.
            // For simplicity, we just take the hit.
            await this.ingest(summary, 'system_reflection', 'semantic');

            console.log("[Cortex] Reflection complete. New memory formed.");
        } finally {
            if (this.limiter) this.limiter.reportUsage(100);
        }
    }

    // --- Helpers ---

    private chunkText(text: string): string[] {
        // Simple paragraph split for now
        return text.split(/\n\s*\n/).filter(c => c.length > 5);
    }
}
