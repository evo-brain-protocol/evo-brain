import { Cortex, SQLiteStorage, ILLMProvider, TokenBucketRateLimiter } from '../src';
import path from 'path';
import fs from 'fs';

// Mock LLM
class MockLLM implements ILLMProvider {
    async embed(text: string): Promise<number[]> {
        // Return random vector of dim 10
        return Array.from({ length: 10 }, () => Math.random());
    }
    async complete(system: string, user: string): Promise<string> {
        return `[AI Response to: ${user.substring(0, 10)}...]`;
    }
}

async function runTest() {
    console.log("--- Starting Brain Test ---");

    // 1. Setup
    const dbPath = path.join(__dirname, 'test-brain.db');
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);

    const storage = new SQLiteStorage(dbPath);
    const llm = new MockLLM();
    const limiter = new TokenBucketRateLimiter(100, 10, 2); // Small limits for test

    const brain = new Cortex(storage, llm, limiter);

    // 2. Init
    await brain.init();
    console.log("✅ Brain Initialized");

    // 3. Ingest
    await brain.ingest("The sky is blue and the sun is bright.", "user");
    await brain.ingest("Evo Protocol is a decentralized agent system.", "user");
    console.log("✅ Ingestion Complete");

    // 4. Recall
    console.log("Testing Recall...");
    const recall = await brain.recall("What color is the sky?");
    console.log(`✅ Recalled ${recall.length} memories.`);
    if (recall.length > 0) {
        console.log(`   Top Memory: ${recall[0].content}`);
    }

    // 5. Process (Full Pipeline)
    console.log("Testing Process Pipeline...");
    const response = await brain.process("Tell me about Evo Protocol.");
    console.log(`✅ Brain Response: ${response}`);

    // 6. Cleanup
    console.log("Closing DB...");
    await storage.close();

    // Tiny delay to allow FS lock release
    await new Promise(r => setTimeout(r, 500));

    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    console.log("--- Test Passed ---");
}

runTest().catch(console.error);
