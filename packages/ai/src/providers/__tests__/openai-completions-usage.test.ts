import { describe, expect, it } from "bun:test";
import { parseChunkUsage } from "../openai-completions";

// Minimal model stub: parseChunkUsage only touches model.cost for calculateCost.
const model = {
	cost: { input: 1, output: 1, cacheRead: 0.5, cacheWrite: 1 },
} as never;

describe("parseChunkUsage — cached token extraction", () => {
	it("extracts cached tokens from prompt_tokens_details when root cached_tokens is 0", () => {
		// Some OpenAI-compatible providers return root cached_tokens: 0 alongside
		// a non-zero prompt_tokens_details.cached_tokens. The ?? chain short-circuited
		// on 0; || falls through to the nested field.
		const usage = parseChunkUsage(
			{
				prompt_tokens: 49316,
				completion_tokens: 186,
				total_tokens: 49502,
				cached_tokens: 0,
				prompt_tokens_details: { cached_tokens: 49216 },
				completion_tokens_details: { reasoning_tokens: 0 },
			},
			model,
			undefined,
		);
		expect(usage.cacheRead).toBe(49216);
	});

	it("extracts cached tokens from prompt_cache_hit_tokens", () => {
		const usage = parseChunkUsage(
			{
				prompt_tokens: 1000,
				completion_tokens: 50,
				total_tokens: 1050,
				cached_tokens: 0,
				prompt_cache_hit_tokens: 800,
				prompt_cache_miss_tokens: 200,
			},
			model,
			undefined,
		);
		expect(usage.cacheRead).toBe(800);
	});

	it("extracts cached tokens from root cached_tokens when non-zero (standard OpenAI pattern)", () => {
		const usage = parseChunkUsage(
			{
				prompt_tokens: 1000,
				completion_tokens: 50,
				total_tokens: 1050,
				cached_tokens: 900,
			},
			model,
			undefined,
		);
		expect(usage.cacheRead).toBe(900);
	});

	it("returns cacheRead 0 when no cached token fields are present", () => {
		const usage = parseChunkUsage(
			{
				prompt_tokens: 100,
				completion_tokens: 10,
				total_tokens: 110,
			},
			model,
			undefined,
		);
		expect(usage.cacheRead).toBe(0);
	});

	it("returns cacheRead 0 when all cached token fields are 0 (first-turn, cold cache)", () => {
		const usage = parseChunkUsage(
			{
				prompt_tokens: 100,
				completion_tokens: 10,
				total_tokens: 110,
				cached_tokens: 0,
				prompt_tokens_details: { cached_tokens: 0 },
			},
			model,
			undefined,
		);
		expect(usage.cacheRead).toBe(0);
	});

	it("prefers the first non-zero field in priority order: root > hit > nested", () => {
		// If root and nested are both non-zero, root wins (preserving original priority).
		const usage = parseChunkUsage(
			{
				prompt_tokens: 1000,
				completion_tokens: 50,
				total_tokens: 1050,
				cached_tokens: 500,
				prompt_cache_hit_tokens: 600,
				prompt_tokens_details: { cached_tokens: 700 },
			},
			model,
			undefined,
		);
		expect(usage.cacheRead).toBe(500);
	});
});
