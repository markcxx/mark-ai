import { tasks } from "../../shared/intent";
import { z } from "zod";
export const skills = z.enum([
  "web",
  "calculator",
  "chart",
  "canvas",
  "diagram",
  "mindmap",
  "draw",
  "writing",
  "translate",
]);
export const inputSchema = z.object({
  model: z.string().min(1).max(640),
  autoModel: z.boolean().optional(),
  // Older clients sent a task map for Auto. Only its presence still matters.
  candidates: z.record(z.enum(tasks), z.string().min(1).max(640)).optional(),
  intentRouting: z.boolean().default(true),
  summaryFollows: z.boolean().optional(),
  searchMode: z.enum(["auto", "always"]).optional(),
  searchQuery: z.string().max(500).optional(),
  prompt: z.string().max(500000),
  system: z.string().max(100000).default(""),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(1000000),
        files: z.array(z.string().uuid()).max(4).optional(),
      }),
    )
    .default([]),
  files: z.array(z.string().uuid()).max(4).default([]),
  continuation: z.string().max(1000000).optional(),
  previousImage: z.string().uuid().optional(),
  tools: z.array(skills).max(20).default([]),
  confirm: z.array(skills).max(20).default([]),
  skillOptions: z.record(z.string().max(64), z.string().max(3000)).default({}),
  sampling: z
    .object({
      maxOutput: z.number().int().min(1).max(1000000),
      stream: z.boolean(),
      thinking: z.enum(["auto", "quick", "deep"]).optional(),
      effort: z.enum(["low", "medium", "high"]).optional(),
      temperature: z.number().min(0).max(2).optional(),
      topP: z.number().min(0).max(1).optional(),
      frequencyPenalty: z.number().min(-2).max(2).optional(),
      presencePenalty: z.number().min(-2).max(2).optional(),
      stops: z.array(z.string().min(1).max(120)).max(8).optional(),
      seed: z.number().int().optional(),
      json: z.boolean().optional(),
    })
    .default({ stream: true, maxOutput: 8192 }),
  search: z
    .object({
      count: z.number().int().min(1).max(20).default(6),
      images: z.boolean().default(true),
      read: z.boolean().default(true),
      period: z.string().max(8).default("all"),
      locale: z.string().max(48).optional(),
      region: z.string().max(48).optional(),
      depth: z.string().max(20).optional(),
      exclude: z.array(z.string().max(250)).max(150).default([]),
      include: z.array(z.string().max(250)).max(150).default([]),
      cache: z.number().min(0).max(360).default(0),
    })
    .prefault({}),
  toolTimeout: z.number().int().min(5).max(360).default(60),
  compress: z.boolean().default(true),
  compressAt: z.number().min(1).max(100).default(80),
  summaryModel: z.string().max(640).optional(),
});
export type ChatRequest = z.infer<typeof inputSchema>;
