/** "Try the demo" is for mock mode (the default) and for a dev backend that has demo tokens on (NEXT_PUBLIC_DEMO_LOGIN=true). */
export function demoLoginEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_LOGIN === "true" || process.env.NEXT_PUBLIC_API_MODE !== "http";
}
