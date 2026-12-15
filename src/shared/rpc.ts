import type { RPCSchema } from "electrobun/main";
import type { Api } from "./api";

type RequestsOf<A> = {
  [K in keyof A]: A[K] extends (params: infer P) => Promise<infer R>
    ? { params: P; response: R }
    : never;
};

export type TerraRPC = {
  bun: RPCSchema<{ requests: RequestsOf<Api>; messages: {} }>;
  webview: RPCSchema<{
    requests: { saveBeforeClose: { params: {}; response: boolean } };
    messages: { updateReady: { version: string } };
  }>;
};
