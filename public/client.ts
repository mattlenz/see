import { edenTreaty } from "@elysiajs/eden";
import type { App } from "../src/server";

export const api = edenTreaty<App>(window.location.origin);
