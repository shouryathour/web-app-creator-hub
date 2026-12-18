// Shared pieces for the Claude connection tools.
import { ToolError, defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { buildTools } from "../ai-chat.server";
import { supabaseForUser } from "./supabase";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Db = any;

export function db(ctx: ToolContext): Db {
  if (!ctx.isAuthenticated()) throw new ToolError("Not signed in. Reconnect Buzzspear in Claude.");
  return supabaseForUser(ctx);
}

export function ok(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
}

export function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new ToolError(res.error.message);
  return res.data;
}

export const dateArg = (what: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .describe(`${what} (YYYY-MM-DD)`);

/** Midday UTC keeps the calendar day stable in every timezone, as the app does. */
export const noon = (day: string) => `${day}T12:00:00.000Z`;
export const today = () => new Date().toISOString().slice(0, 10);

/** Look a setting up by its name, so callers never need internal ids. */
export async function idByName(sb: Db, table: string, column: string, name: string, extra?: Record<string, string>) {
  let q = sb.from(table).select(`id,${column}`);
  for (const [k, v] of Object.entries(extra ?? {})) q = q.eq(k, v);
  const rows = must(await q) as Record<string, string>[];
  const want = name.trim().toLowerCase();
  const hit = rows.find((r) => String(r[column] ?? "").toLowerCase() === want);
  if (!hit) {
    throw new ToolError(
      `No ${table.replace(/_/g, " ")} named "${name}". Options: ${rows.map((r) => r[column]).join(", ") || "none"}`,
    );
  }
  return hit["id"] as string;
}

export async function loadLead(sb: Db, id: string) {
  const lead = must(await sb.from("leads").select("*").eq("id", id).maybeSingle()) as Record<string, any> | null;
  if (!lead) throw new ToolError("Lead not found, or you don't have access to it. Use search_leads to get its id.");
  return lead;
}

type ReadKey = keyof ReturnType<typeof buildTools>;

/** Re-use an Ask AI read tool, so Claude and the in-app chat always report the same numbers. */
export function readTool(key: ReadKey, title: string) {
  const spec = (buildTools(null as any) as any)[key];
  const shape = (spec.inputSchema as z.ZodObject<any>).shape as Record<string, z.ZodTypeAny>;
  const inputSchema: Record<string, z.ZodTypeAny> = {};
  for (const [k, v] of Object.entries(shape)) {
    inputSchema[k] = v.isNullable() || v instanceof z.ZodBoolean ? v.optional() : v;
  }
  return defineTool({
    name: key,
    title,
    description: spec.description as string,
    inputSchema,
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    handler: async (args: Record<string, unknown>, ctx) => {
      const filled: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(shape)) {
        filled[k] = args[k] ?? (v instanceof z.ZodBoolean ? false : v.isNullable() ? null : undefined);
      }
      try {
        const live = (buildTools(db(ctx)) as any)[key];
        return ok(await live.execute(filled, { toolCallId: "mcp", messages: [] }));
      } catch (e) {
        if (e instanceof ToolError) throw e;
        throw new ToolError(e instanceof Error ? e.message : "Could not read the tracker");
      }
    },
  });
}
