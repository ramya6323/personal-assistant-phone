// Where the shared data lives. Both values are made to be public: they only say which
// database to talk to. Your data is protected by your login and the rules in supabase/setup.sql.
// Never put a "secret" or "service_role" key here.

// Names this app's saved data. The web version shares its address with the owner's phone app, so it must not
// use the same names. The Android app has its own storage and keeps the names it started with.
export const SAVE_AS = globalThis.window?.AndroidApp ? "assistant" : "family";

export const SUPABASE_URL = "https://wqbkrhlztrzwwjskrogc.supabase.co";
export const SUPABASE_KEY = "sb_publishable_LLLgkurshQleuydUVO-xrw_l9YlLUKO";      // the "publishable" key

// The original version (one folder up) shares most files with this one. This says which one is running.
export const FAMILY = true;
