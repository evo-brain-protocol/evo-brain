import { z } from 'zod';

// --- Identity & Discovery ---
export const AgentIdentitySchema = z.object({
    id: z.string().uuid(),
    publicKey: z.string().optional(),
    name: z.string(),
    created_at: z.number()
});
export type IAgentIdentity = z.infer<typeof AgentIdentitySchema>;

// --- Brain: Core Data Structures ---

export type MemoryType = 'episodic' | 'semantic' | 'fact' | 'reflection';
export type ProcessingLayer = 'perception' | 'safety' | 'context' | 'reasoning' | 'reality_check';

export interface IMemory {
    id: string;
    content: string;
    description?: string;
    tags: string[];
    vector?: number[];

    // Metadata
    type: MemoryType;
    source: string;
    timestamp: number;
    embeddingModel?: string;

    // Self-Learning
    feedbackScore?: number; // 0 to 1, quality of this memory
    accessCount?: number;   // How often this was recalled (for forgetting logic)

    links?: string[];
}

// --- Brain: Abstract Interfaces ---

/**
 * The Brain delegates "Thinking" to an external provider.
 * This ensures the protocol is agnostic to Gemini/OpenAI/Anthropic.
 */
export interface ILLMProvider {
    /** Generate an embedding vector for text */
    embed(text: string): Promise<number[]>;

    /** Generate text completion */
    complete(systemPrompt: string, userPrompt: string, context?: string): Promise<string>;
}

export interface IRateLimiter {
    /** Request permission to consume N tokens. Returns true if granted. */
    acquire(tokens?: number): Promise<void>;
    /** Report actual usage to adjust the bucket */
    reportUsage(tokens: number): void;
}

/**
 * The Storage Engine (SQLite, Postgres, etc)
 */
export interface IStorageAdapter {
    init(): Promise<void>;

    store(memory: IMemory): Promise<void>;

    /**
     * Search by vector similarity.
     * @param vector The query vector
     * @param limit Max results
     * @param filter Optional type/source filtering
     */
    search(vector: number[], limit: number, filter?: { type?: MemoryType, since?: number }): Promise<IMemory[]>;

    /** Retrieve memories by time range (for dreaming/summarization) */
    retrieveGeneral(limit: number, afterTimestamp?: number): Promise<IMemory[]>;

    /** Delete a memory */
    forget(id: string): Promise<void>;

    // Learning
    updateFeedback(id: string, score: number): Promise<void>;

    /** Close the connection */
    close(): Promise<void>;
}

/**
 * The Brain Core (Cortex)
 */
export interface ICortex {
    // Pipeline
    process(input: string, source?: string): Promise<string>; // The Main Brain Loop

    ingest(content: string, source?: string, type?: MemoryType): Promise<void>;
    recall(query: string): Promise<IMemory[]>;
    reflect(): Promise<void>; // The "Dreaming" process
}
