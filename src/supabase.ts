import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_KEY;

if (!url || !key) {
  throw new Error(
    "Missing SUPABASE_URL or SUPABASE_KEY environment variables. " +
      "Copy .env.example to .env and fill in your Supabase project values."
  );
}

export const supabase = createClient(url, key, {
  auth: { persistSession: false },
});
