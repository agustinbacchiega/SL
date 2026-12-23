'use strict';

/* ================= ONLINE · configuration ================= */

// Supabase → Project Settings → API. Both values are public by design: what protects the
// data is Row Level Security (supabase/migrations). Never put a secret or service_role key here.
// While they are empty the app is SOLO only and shows no trace of ONLINE.
const ONLINE_CONFIG = {
  url: '', // https://xxxxxxxx.supabase.co
  key: '', // publishable (sb_publishable_…) or anon key
};
