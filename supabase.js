
const SUPABASE_URL = "https://musmxcjdpdcisqxqicbx.supabase.co";

const SUPABASE_KEY = "sb_publishable_nqx444R6MAB2YTwu9gIjKQ_HNPxvG3K";

const { createClient } = window.supabase;

let db = createClient(SUPABASE_URL, SUPABASE_KEY);

window.db = db;

console.log("LearnHub connected to Supabase");
