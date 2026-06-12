import { expect, test, describe, beforeAll, afterAll } from "bun:test";
import { execSync } from "child_process";
import { existsSync, unlinkSync, rmSync, mkdirSync } from "fs";
import { join } from "path";

const CLI_PATH = "src/index.ts";
const TEST_STORAGE_DIR = join(process.cwd(), ".agent-memory-test");
const TEST_STORAGE_FILE = join(TEST_STORAGE_DIR, "index.json");

// Helper to run CLI commands
function runCLI(args: string) {
  try {
    const output = execSync(`HOME=${process.cwd()} bun ${CLI_PATH} ${args}`, {
      encoding: "utf-8",
      env: { ...process.env, HOME: process.cwd() }
    });
    return output;
  } catch (e: any) {
    return e.stdout || e.message;
  }
}

describe("Semantic Index Optimizer CLI", () => {
  
  beforeAll(() => {
    // Setup clean environment for tests
    if (existsSync(TEST_STORAGE_DIR)) {
      rmSync(TEST_STORAGE_DIR, { recursive: true });
    }
    // We override HOME in runCLI to use current directory's .agent-memory
  });

  afterAll(() => {
    // Cleanup
    const localDir = join(process.cwd(), ".agent-memory");
    if (existsSync(localDir)) {
      rmSync(localDir, { recursive: true });
    }
  });

  test("should add a memory successfully", () => {
    const output = runCLI("add 'Agent memory systems are critical' --importance 0.9 --tags core,agent");
    expect(output).toContain("✅ Memory indexed successfully");
  });

  test("should show statistics", () => {
    const output = runCLI("stats");
    expect(output).toContain("📊 Semantic Index Stats");
    expect(output).toContain("Total Memories: 1");
    expect(output).toContain("core: 1");
    expect(output).toContain("agent: 1");
  });

  test("should query relevant memory", () => {
    const output = runCLI("query 'memory system'");
    expect(output).toContain("Found 1 relevant memories");
    expect(output).toContain("Agent memory systems are critical");
  });

  test("should query with tag filter", () => {
    // Add another memory
    runCLI("add 'Cost optimization is key' --tags cost");
    
    const outputAll = runCLI("query 'optimize'");
    expect(outputAll).toContain("Found 2 relevant memories");

    const outputTagged = runCLI("query 'optimize' --tags cost");
    expect(outputTagged).toContain("Found 1 relevant memories");
    expect(outputTagged).toContain("Cost optimization is key");
  });

  test("should optimize and remove low impact memories", () => {
    // Add memory with low importance and old date simulation is hard with CLI, 
    // but we can test the optimize command logic by lowering threshold.
    runCLI("add 'Temporary buffer' --importance 0.01");
    
    const statsBefore = runCLI("stats");
    expect(statsBefore).toContain("Total Memories: 3");

    const output = runCLI("optimize --threshold 0.02");
    expect(output).toContain("Removed 1 low-impact memories");

    const statsAfter = runCLI("stats");
    expect(statsAfter).toContain("Total Memories: 2");
  });

  test("should export index", () => {
    const exportPath = "test-export.json";
    const output = runCLI(`export ${exportPath}`);
    expect(output).toContain(`✅ Exported index to ${exportPath}`);
    expect(existsSync(exportPath)).toBe(true);
    unlinkSync(exportPath);
  });

  test("should handle no results gracefully", () => {
    const output = runCLI("query 'unrelated topic' -s 0.99");
    expect(output).toContain("No relevant memories found");
  });
});
