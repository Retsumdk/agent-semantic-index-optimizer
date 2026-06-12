# Agent Semantic Index Optimizer

Specialized indexing for AI agent memory that prioritizes high-impact historical contexts using a multi-factor scoring engine.

## Overview

The `agent-semantic-index-optimizer` provides a robust, local semantic memory layer for AI agents. Unlike simple vector stores, it weights retrieval based on semantic relevance, inherent importance, recency, and frequency of access. It also includes an autonomous compaction engine to prune low-impact memories, maintaining high context efficiency.

## Features

- **Multi-Factor Prioritization:** Scores memories using:
  - **Semantic Relevance:** Cosine similarity on local vector embeddings.
  - **Contextual Importance:** Explicit weights assigned during indexing.
  - **Temporal Decay:** Recency bias using exponential decay.
  - **Frequency Bias:** Boosts frequently accessed "knowledge nodes."
- **Local Vector Engine:** Implements vector space operations for semantic search without external dependencies.
- **Autonomous Compaction:** `optimize` command prunes memories that have fallen below impact thresholds.
- **Filtering:** Supports tag-based filtering and date-range constraints.
- **Persistence:** Local JSON-based storage with automatic state management.

## Installation

```bash
git clone https://github.com/Retsumdk/agent-semantic-index-optimizer.git
cd agent-semantic-index-optimizer
bun install
```

## Usage

### Adding Memories
Add a new memory with an importance score and tags.
```bash
bun src/index.ts add "The agent must always verify credentials before execution." --importance 0.9 --tags security,policy
```

### Querying
Search the memory index. The engine automatically weights the results.
```bash
bun src/index.ts query "verify credentials" --limit 3 --tags security
```

### Optimization & Compaction
Remove low-impact memories that have decayed over time.
```bash
bun src/index.ts optimize --threshold 0.1
```

### Statistics
View the state of the memory index and tag distribution.
```bash
bun src/index.ts stats
```

## Scoring Algorithm

The prioritization score is calculated as:
`Score = (SemanticRelevance * 0.6) + (Importance * 0.2) + (RecencyScore * 0.1) + (FrequencyScore * 0.1)`

- **RecencyScore:** `exp(-daysOld / 30)`
- **FrequencyScore:** `min(accessCount / 100, 1.0)`

## Architecture

- **Language:** TypeScript (Bun Runtime)
- **CLI Framework:** Commander.js
- **Storage:** Local JSON Schema in `~/.agent-memory/index.json`

## Development

Run tests to verify the engine:
```bash
bun test
```

## License

MIT License

---

Built by [Retsumdk](https://github.com/Retsumdk)
