import Electrobun, { Electroview } from "electrobun/view";
import type { Api } from "../shared/api";
import type { TerraRPC } from "../shared/rpc";

const rpc = Electroview.defineRPC<TerraRPC>({
  maxRequestTime: 30000,
  handlers: { requests: {}, messages: {} },
});

const electrobun = new Electrobun.Electroview({ rpc });

export const api = new Proxy({} as Api, {
  get:
    (_, method: string) =>
    (params: object = {}) =>
      electrobun.rpc!.request(method as keyof Api, params as never),
});
