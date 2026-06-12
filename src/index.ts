#!/usr/bin/env bun
/**
 * agent-semantic-index-optimizer
 * Specialized indexing for agent memory prioritizing high-impact historical contexts.
 * 
 * Features:
 * - Multi-factor prioritization scoring (Semantic, Recency, Frequency, Importance)
 * - Local vector similarity simulation
 * - Autonomous memory compaction
 * - Persistent memory storage
 * - Tag-based and Date-range filtering
 */

import { Command } from "commander";
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "fs";
import { join, dirname } from "path";

// --- Types & Interfaces ---

interface MemoryMetadata {
  id: string;
  createdAt: number;
  lastAccessedAt: number;
  accessCount: number;
  importance: number; // 0.0 to 1.0
  tags: string[];
}

interface Memory {
  content: string;
  embedding: number[];
  metadata: MemoryMetadata;
}

interface SearchOptions {
  limit?: number;
  minScore?: number;
  weightSemantic?: number;
  weightImportance?: number;
  weightRecency?: number;
  weightFrequency?: number;
  tags?: string[];
  startDate?: number;
  endDate?: number;
}

interface SearchResult extends Memory {
  score: number;
  relevance: number;
}

// --- Constants ---

const STORAGE_DIR = join(process.env.HOME || ".", ".agent-memory");
const STORAGE_FILE = join(STORAGE_DIR, "index.json");

// --- Utility Functions ---

/**
 * Basic vector math for similarity.
 * In a production environment, this would use a real embedding model and vector DB.
 */
function cosineSimilarity(v1: number[], v2: number[]): number {
  if (v1.length !== v2.length) return 0;
  let dotProduct = 0;
  let mag1 = 0;
  let mag2 = 0;
  for (let i = 0; i < v1.length; i++) {
    dotProduct += v1[i] * v2[i];
    mag1 += v1[i] * v1[i];
    mag2 += v2[i] * v2[i];
  }
  const magnitude = Math.sqrt(mag1) * Math.sqrt(mag2);
  return magnitude === 0 ? 0 : dotProduct / magnitude;
}

/**
 * Simple hash-based embedding simulation for demonstration.
 * In practice, replace with OpenAI or local transformer embeddings.
 */
function generateMockEmbedding(text: string): number[] {
  const size = 128;
  const embedding = new Array(size).fill(0);
  const words = text.toLowerCase().split(/\W+/);
  
  for (const word of words) {
    if (!word) continue;
    for (let i = 0; i < word.length; i++) {
      const charCode = word.charCodeAt(i);
      const index = (charCode * (i + 1)) % size;
      embedding[index] += 1 / word.length;
    }
  }
  
  // Normalize
  const magSq = embedding.reduce((sum, val) => sum + val * val, 0);
  const mag = Math.sqrt(magSq);
  return mag === 0 ? embedding : embedding.map(v => v / mag);
}

// --- Core Engine ---

class SemanticIndexOptimizer {
  private memories: Memory[] = [];

  constructor() {
    this.load();
  }

  /**
   * Adds a new memory to the index.
   */
  public addMemory(content: string, importance: number = 0.5, tags: string[] = []): string {
    const id = crypto.randomUUID();
    const now = Date.now();
    
    const memory: Memory = {
      content,
      embedding: generateMockEmbedding(content),
      metadata: {
        id,
        createdAt: now,
        lastAccessedAt: now,
        accessCount: 0,
        importance,
        tags
      }
    };

    this.memories.push(memory);
    this.save();
    return id;
  }

  /**
   * Search and prioritize memories based on multiple signals.
   */
  public query(text: string, options: SearchOptions = {}): SearchResult[] {
    const {
      limit = 5,
      minScore = 0.1,
      weightSemantic = 0.6,
      weightImportance = 0.2,
      weightRecency = 0.1,
      weightFrequency = 0.1,
      tags = [],
      startDate,
      endDate
    } = options;

    const queryEmbedding = generateMockEmbedding(text);
    const now = Date.now();

    // Filter by tags and date range first
    let candidates = this.memories;
    
    if (tags.length > 0) {
      candidates = candidates.filter(m => 
        tags.every(t => m.metadata.tags.includes(t))
      );
    }

    if (startDate) {
      candidates = candidates.filter(m => m.metadata.createdAt >= startDate);
    }

    if (endDate) {
      candidates = candidates.filter(m => m.metadata.createdAt <= endDate);
    }

    const results: SearchResult[] = candidates.map(memory => {
      // 1. Semantic Relevance
      const relevance = cosineSimilarity(queryEmbedding, memory.embedding);

      // 2. Recency Score (Exponential decay over 30 days)
      const daysOld = (now - memory.metadata.createdAt) / (1000 * 60 * 60 * 24);
      const recency = Math.exp(-daysOld / 30);

      // 3. Frequency Score (Normalized access count)
      const frequency = Math.min(memory.metadata.accessCount / 100, 1.0);

      // 4. Importance Score (Inherent importance)
      const importance = memory.metadata.importance;

      // Calculate Total Score
      const score = (relevance * weightSemantic) + 
                    (importance * weightImportance) + 
                    (recency * weightRecency) + 
                    (frequency * weightFrequency);

      return {
        ...memory,
        score,
        relevance
      };
    });

    // Sort by score descending
    const filtered = results
      .filter(r => r.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    // Update access metadata for retrieved memories
    filtered.forEach(r => {
      const idx = this.memories.findIndex(m => m.metadata.id === r.metadata.id);
      if (idx !== -1) {
        this.memories[idx].metadata.lastAccessedAt = now;
        this.memories[idx].metadata.accessCount += 1;
      }
    });

    this.save();
    return filtered;
  }

  /**
   * Compaction removes "dead" or low-impact memories.
   */
  public optimize(threshold: number = 0.05): number {
    const initialCount = this.memories.length;
    const now = Date.now();
    
    this.memories = this.memories.filter(memory => {
      // Decay importance over time if not accessed
      const daysSinceLastAccess = (now - memory.metadata.lastAccessedAt) / (1000 * 60 * 60 * 24);
      const decayFactor = Math.exp(-daysSinceLastAccess / 60);
      const currentImpact = memory.metadata.importance * decayFactor;
      
      return currentImpact >= threshold;
    });

    this.save();
    return initialCount - this.memories.length;
  }

  /**
   * Persistence
   */
  private load() {
    if (existsSync(STORAGE_FILE)) {
      try {
        const data = readFileSync(STORAGE_FILE, "utf-8");
        this.memories = JSON.parse(data);
      } catch (e) {
        console.error("Failed to load memory storage:", e);
      }
    }
  }

  private save() {
    try {
      if (!existsSync(STORAGE_DIR)) {
        mkdirSync(STORAGE_DIR, { recursive: true });
      }
      writeFileSync(STORAGE_FILE, JSON.stringify(this.memories, null, 2));
    } catch (e) {
      console.error("Failed to save memory storage:", e);
    }
  }

  public getStats() {
    return {
      totalMemories: this.memories.length,
      avgImportance: this.memories.length > 0 
        ? this.memories.reduce((acc, m) => acc + m.metadata.importance, 0) / this.memories.length 
        : 0,
      storagePath: STORAGE_FILE,
      tagCloud: this.getTagCloud()
    };
  }

  private getTagCloud(): Record<string, number> {
    const cloud: Record<string, number> = {};
    this.memories.forEach(m => {
      m.metadata.tags.forEach(t => {
        cloud[t] = (cloud[t] || 0) + 1;
      });
    });
    return cloud;
  }
}

// --- CLI Interface ---

const indexer = new SemanticIndexOptimizer();
const program = new Command();

program
  .name("agent-semantic-index-optimizer")
  .description("Specialized indexing for agent memory")
  .version("1.0.0");

program
  .command("add")
  .description("Add a memory to the index")
  .argument("<content>", "The memory content")
  .option("-i, --importance <number>", "Importance score (0-1)", "0.5")
  .option("-t, --tags <tags>", "Comma-separated tags", "")
  .action((content, options) => {
    const importance = parseFloat(options.importance);
    const tags = options.tags ? options.tags.split(",") : [];
    const id = indexer.addMemory(content, importance, tags);
    console.log(`✅ Memory indexed successfully. ID: ${id}`);
  });

program
  .command("query")
  .description("Query the memory index")
  .argument("<text>", "Query text")
  .option("-l, --limit <number>", "Result limit", "5")
  .option("-s, --min-score <number>", "Minimum score threshold", "0.1")
  .option("-t, --tags <tags>", "Filter by tags (comma-separated)", "")
  .option("--start <date>", "Start date (YYYY-MM-DD)", "")
  .option("--end <date>", "End date (YYYY-MM-DD)", "")
  .action((text, options) => {
    const queryOptions: SearchOptions = {
      limit: parseInt(options.limit),
      minScore: parseFloat(options.minScore),
      tags: options.tags ? options.tags.split(",") : []
    };

    if (options.start) queryOptions.startDate = new Date(options.start).getTime();
    if (options.end) queryOptions.endDate = new Date(options.end).getTime();

    const results = indexer.query(text, queryOptions);

    if (results.length === 0) {
      console.log("No relevant memories found.");
      return;
    }

    console.log(`\n🔍 Found ${results.length} relevant memories:\n`);
    results.forEach((r, i) => {
      console.log(`[${i + 1}] Score: ${r.score.toFixed(4)} | Relevance: ${r.relevance.toFixed(4)} | Importance: ${r.metadata.importance}`);
      console.log(`Content: ${r.content.substring(0, 200)}${r.content.length > 200 ? '...' : ''}`);
      console.log(`Tags: ${r.metadata.tags.join(", ") || 'none'}\n`);
    });
  });

program
  .command("optimize")
  .description("Perform memory compaction and optimization")
  .option("-t, --threshold <number>", "Impact threshold for deletion", "0.05")
  .action((options) => {
    const threshold = parseFloat(options.threshold);
    const removed = indexer.optimize(threshold);
    console.log(`✨ Optimization complete. Removed ${removed} low-impact memories.`);
    const stats = indexer.getStats();
    console.log(`Current Index Size: ${stats.totalMemories} memories.`);
  });

program
  .command("stats")
  .description("Show memory index statistics")
  .action(() => {
    const stats = indexer.getStats();
    console.log("\n📊 Semantic Index Stats:");
    console.log(`- Total Memories: ${stats.totalMemories}`);
    console.log(`- Average Importance: ${stats.avgImportance.toFixed(4)}`);
    console.log(`- Storage: ${stats.storagePath}`);
    console.log("- Tag Distribution:");
    Object.entries(stats.tagCloud).forEach(([tag, count]) => {
      console.log(`  - ${tag}: ${count}`);
    });
    console.log("");
  });

program
  .command("export")
  .description("Export the index to a JSON file")
  .argument("<path>", "Path to export file")
  .action((path) => {
    try {
      const data = readFileSync(STORAGE_FILE, "utf-8");
      writeFileSync(path, data);
      console.log(`✅ Exported index to ${path}`);
    } catch (e) {
      console.error(`❌ Export failed: ${e}`);
    }
  });

program.parse();
