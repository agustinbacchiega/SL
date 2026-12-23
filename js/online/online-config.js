'use strict';

/* ================= ONLINE · configuration ================= */

// Supabase → Project Settings → API. Both values are public by design: what protects the
// data is Row Level Security (supabase/migrations). Never put a secret or service_role key here.
// While they are empty the app is SOLO only and shows no trace of ONLINE.
const ONLINE_CONFIG = {
  url: 'https://ealxcaqwqjrvtguftqye.supabase.co',
  key: 'sb_publishable_YX-m49cqerb5mEcEGpzKWQ_jQxnQIi5', // public by design
  // false while the project has no mail service (SMTP): accounts are created without verifying the
  // address, so a lost password can't be recovered and the app says so.
  mail: false,
};
