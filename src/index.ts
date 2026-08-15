#!/usr/bin/env node
import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { supabase } from "./supabase.js";

// This server is READ-ONLY by design: every tool below issues a `select`
// or calls a `stable` read-only Postgres RPC. There are intentionally no
// insert/update/delete tools, so the connected AI can inspect AdPulse data
// but never modify it.

const server = new McpServer({
  name: "adpulse-mcp-server",
  version: "1.0.0",
});

function jsonResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

function errorResult(message: string) {
  return {
    content: [{ type: "text" as const, text: `Error: ${message}` }],
    isError: true,
  };
}

server.registerTool(
  "list_campaigns",
  {
    title: "List campaigns",
    description: "List ad campaigns, optionally filtered by status or platform.",
    inputSchema: {
      status: z.enum(["active", "paused", "ended"]).optional(),
      platform: z.enum(["google", "meta", "tiktok", "linkedin", "other"]).optional(),
    },
  },
  async ({ status, platform }) => {
    let query = supabase.from("campaigns").select("*").order("created_at", { ascending: false });
    if (status) query = query.eq("status", status);
    if (platform) query = query.eq("platform", platform);
    const { data, error } = await query;
    if (error) return errorResult(error.message);
    return jsonResult(data);
  }
);

server.registerTool(
  "list_ads",
  {
    title: "List ads",
    description: "List ads, optionally filtered by campaign_id or status.",
    inputSchema: {
      campaign_id: z.string().uuid().optional(),
      status: z.enum(["active", "paused", "ended"]).optional(),
    },
  },
  async ({ campaign_id, status }) => {
    let query = supabase.from("ads").select("*").order("created_at", { ascending: false });
    if (campaign_id) query = query.eq("campaign_id", campaign_id);
    if (status) query = query.eq("status", status);
    const { data, error } = await query;
    if (error) return errorResult(error.message);
    return jsonResult(data);
  }
);

server.registerTool(
  "get_overview_stats",
  {
    title: "Get overview stats",
    description:
      "Aggregate impressions, clicks, leads, converted leads and lead value for a date range.",
    inputSchema: {
      start_date: z.string().describe("YYYY-MM-DD"),
      end_date: z.string().describe("YYYY-MM-DD"),
    },
  },
  async ({ start_date, end_date }) => {
    const { data, error } = await supabase.rpc("get_overview_stats", {
      p_start: start_date,
      p_end: end_date,
    });
    if (error) return errorResult(error.message);
    return jsonResult(data);
  }
);

server.registerTool(
  "get_daily_series",
  {
    title: "Get daily series",
    description: "Day-by-day impressions, clicks and leads for a date range.",
    inputSchema: {
      start_date: z.string().describe("YYYY-MM-DD"),
      end_date: z.string().describe("YYYY-MM-DD"),
    },
  },
  async ({ start_date, end_date }) => {
    const { data, error } = await supabase.rpc("get_daily_series", {
      p_start: start_date,
      p_end: end_date,
    });
    if (error) return errorResult(error.message);
    return jsonResult(data);
  }
);

server.registerTool(
  "get_campaign_performance",
  {
    title: "Get campaign performance",
    description: "Impressions, clicks and leads per campaign for a date range.",
    inputSchema: {
      start_date: z.string().describe("YYYY-MM-DD"),
      end_date: z.string().describe("YYYY-MM-DD"),
    },
  },
  async ({ start_date, end_date }) => {
    const { data, error } = await supabase.rpc("get_campaign_performance", {
      p_start: start_date,
      p_end: end_date,
    });
    if (error) return errorResult(error.message);
    return jsonResult(data);
  }
);

server.registerTool(
  "get_ad_performance",
  {
    title: "Get ad performance",
    description: "Impressions, clicks and leads per ad within a campaign, for a date range.",
    inputSchema: {
      campaign_id: z.string().uuid(),
      start_date: z.string().describe("YYYY-MM-DD"),
      end_date: z.string().describe("YYYY-MM-DD"),
    },
  },
  async ({ campaign_id, start_date, end_date }) => {
    const { data, error } = await supabase.rpc("get_ad_performance", {
      p_campaign_id: campaign_id,
      p_start: start_date,
      p_end: end_date,
    });
    if (error) return errorResult(error.message);
    return jsonResult(data);
  }
);

server.registerTool(
  "list_leads",
  {
    title: "List leads",
    description:
      "List leads, optionally filtered by status or campaign_id. Contact details (name/email/phone) " +
      "are omitted unless include_contact is true, to avoid leaking PII by default.",
    inputSchema: {
      status: z.enum(["new", "qualified", "converted", "lost"]).optional(),
      campaign_id: z.string().uuid().optional(),
      include_contact: z.boolean().optional().default(false),
      limit: z.number().int().min(1).max(200).optional().default(50),
    },
  },
  async ({ status, campaign_id, include_contact, limit }) => {
    const columns = include_contact
      ? "id, campaign_id, ad_id, name, email, phone, value, status, created_at"
      : "id, campaign_id, ad_id, value, status, created_at";
    let query = supabase
      .from("leads")
      .select(columns)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (status) query = query.eq("status", status);
    if (campaign_id) query = query.eq("campaign_id", campaign_id);
    const { data, error } = await query;
    if (error) return errorResult(error.message);
    return jsonResult(data);
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
