/** Transport boundary shared by feature services and isolated development adapters. */
export interface GatewayClient {
  request<T = unknown>(
    method: string,
    params?: unknown,
    options?: { timeoutMs?: number | null; signal?: AbortSignal },
  ): Promise<T>
}
