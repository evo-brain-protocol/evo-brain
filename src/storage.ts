import { IStorageAdapter } from './index';

// We will need to install 'better-sqlite3' and '@libsql/client' in the consumer app, 
// OR simpler: we just define the interface here and the app implements the actual DB logic.
// This prevents the protocol package from being bloated with DB drivers.

export class StorageError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "StorageError";
    }
}

// The protocol just exports the helper that the App will use.
export interface IVectorPoint {
    id: string;
    vector: number[];
    payload: {
        content: string;
        source?: string;
        timestamp: number;
        type: 'fact' | 'episode' | 'summary';
    };
}
