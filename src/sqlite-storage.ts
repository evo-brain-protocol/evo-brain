import Database from 'better-sqlite3';
import { IStorageAdapter, IMemory, MemoryType } from './types';

export class SQLiteStorage implements IStorageAdapter {
    private db: Database.Database;

    constructor(dbPath: string) {
        this.db = new Database(dbPath);
    }

    async init(): Promise<void> {
        // Create Memories Table
        // Vector is stored as a JSON string for simplicity in v1. 
        // For production scale >100k, we would use a Blob/Buffer structure.
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS memories (
                id TEXT PRIMARY KEY,
                content TEXT NOT NULL,
                description TEXT,
                tags TEXT, -- JSON array
                vector TEXT, -- JSON array of numbers
                type TEXT NOT NULL,
                source TEXT,
                timestamp INTEGER NOT NULL,
                embedding_model TEXT,
                feedback_score REAL DEFAULT 0,
                access_count INTEGER DEFAULT 0
            );
            CREATE INDEX IF NOT EXISTS idx_timestamp ON memories(timestamp);
            CREATE INDEX IF NOT EXISTS idx_type ON memories(type);
        `);
    }

    async store(memory: IMemory): Promise<void> {
        const insert = this.db.prepare(`
            INSERT OR REPLACE INTO memories (id, content, description, tags, vector, type, source, timestamp, embedding_model, feedback_score, access_count)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        insert.run(
            memory.id,
            memory.content,
            memory.description || null,
            JSON.stringify(memory.tags || []),
            memory.vector ? JSON.stringify(memory.vector) : null,
            memory.type,
            memory.source,
            memory.timestamp,
            memory.embeddingModel || null,
            memory.feedbackScore || 0,
            memory.accessCount || 0
        );
    }

    async search(vector: number[], limit: number, filter?: { type?: MemoryType, since?: number }): Promise<IMemory[]> {
        // 1. Fetch Candidates (Optionally filtered by time/type to reduce search space)
        let query = `SELECT * FROM memories WHERE vector IS NOT NULL`;
        let params: any[] = [];

        if (filter?.since) {
            query += ` AND timestamp > ?`;
            params.push(filter.since);
        }
        if (filter?.type) {
            query += ` AND type = ?`;
            params.push(filter.type);
        }

        // Fetch
        const stmt = this.db.prepare(query);
        const rows = stmt.all(...params) as any[];

        // 2. Compute Cosine Similarity
        // Self-Learning Boost: Memories with higher feedback score get a boost in ranking.
        const similarities = rows.map(row => {
            const rowVector = JSON.parse(row.vector) as number[];

            let score = cosineSimilarity(vector, rowVector);

            // Boost highly rated memories slightly (e.g., +10% if score is 1.0)
            if (row.feedback_score) {
                score *= (1 + (row.feedback_score * 0.1));
            }

            return {
                ...row,
                tags: JSON.parse(row.tags),
                vector: rowVector,
                feedbackScore: row.feedback_score,
                accessCount: row.access_count,
                _score: score
            };
        });

        // 3. Sort and Limit
        similarities.sort((a, b) => b._score - a._score);

        return similarities.slice(0, limit);
    }

    async retrieveGeneral(limit: number, afterTimestamp?: number): Promise<IMemory[]> {
        let query = "SELECT * FROM memories";
        const params: any[] = [];

        if (afterTimestamp) {
            query += " WHERE timestamp > ?";
            params.push(afterTimestamp);
        }

        query += " ORDER BY timestamp DESC LIMIT ?";
        params.push(limit);

        const rows = this.db.prepare(query).all(...params) as any[];

        return rows.map(row => ({
            ...row,
            tags: JSON.parse(row.tags),
            vector: row.vector ? JSON.parse(row.vector) : undefined,
            feedbackScore: row.feedback_score,
            accessCount: row.access_count
        }));
    }

    async forget(id: string): Promise<void> {
        this.db.prepare("DELETE FROM memories WHERE id = ?").run(id);
    }

    async updateFeedback(id: string, score: number): Promise<void> {
        this.db.prepare("UPDATE memories SET feedback_score = ? WHERE id = ?").run(score, id);
    }

    async close(): Promise<void> {
        this.db.close();
    }
}

// --- Utils ---

function cosineSimilarity(vecA: number[], vecB: number[]): number {
    if (vecA.length !== vecB.length) return 0;

    let dot = 0;
    let magA = 0;
    let magB = 0;

    for (let i = 0; i < vecA.length; i++) {
        dot += vecA[i] * vecB[i];
        magA += vecA[i] * vecA[i];
        magB += vecB[i] * vecB[i];
    }

    magA = Math.sqrt(magA);
    magB = Math.sqrt(magB);

    if (magA === 0 || magB === 0) return 0;
    return dot / (magA * magB);
}
