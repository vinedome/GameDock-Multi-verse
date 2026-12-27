
import { createClient } from "@supabase/supabase-js";

const url = "https://aeixzuojhxtbtbrafqsd.supabase.co";

const key = "sb_publishable_aV_YFXP45dTIqHQh33csvg_kykXU0vd";

export const supabase = createClient(url, key);

export const backendReady = true;
