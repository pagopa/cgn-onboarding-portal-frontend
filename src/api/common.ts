/* eslint-disable @typescript-eslint/no-explicit-any */

import {
  MutationCache,
  QueryCache,
  QueryClient,
  UseQueryOptions,
  useQuery as reactQueryUseQuery,
  useMutation as reactQueryUseMutation,
  UseQueryResult,
  UseMutationOptions,
  UseMutationResult
} from "@tanstack/react-query";
import { AxiosError, AxiosResponse, RawAxiosRequestConfig } from "axios";
import { authenticationStore } from "../authentication/authenticationStore";
import {
  getErrorTitle,
  Severity,
  tooltipTriggerStore
} from "../context/tooltip";
import * as GeneratedPublic from "./generated_public";
import * as GeneratedIndex from "./generated";
import * as GeneratedBackoffice from "./generated_backoffice";

const API_DOMAIN = import.meta.env.CGN_API_URL;

export const API_PUBLIC_BASE_URL = `${API_DOMAIN}/public/v1`;

const PublicApi = {
  Help: new GeneratedPublic.HelpApi(undefined, API_PUBLIC_BASE_URL)
};

export const API_INDEX_BASE_URL = `${API_DOMAIN}/api/v1`;

const IndexApi = {
  Agreement: new GeneratedIndex.AgreementApi(undefined, API_INDEX_BASE_URL),
  Profile: new GeneratedIndex.ProfileApi(undefined, API_INDEX_BASE_URL),
  Discount: new GeneratedIndex.DiscountApi(undefined, API_INDEX_BASE_URL),
  Bucket: new GeneratedIndex.BucketApi(undefined, API_INDEX_BASE_URL),
  Document: new GeneratedIndex.DocumentApi(undefined, API_INDEX_BASE_URL),
  DocumentTemplate: new GeneratedIndex.DocumentTemplateApi(
    undefined,
    API_INDEX_BASE_URL
  ),
  ApiToken: new GeneratedIndex.ApiTokenApi(undefined, API_INDEX_BASE_URL),
  Help: new GeneratedIndex.HelpApi(undefined, API_INDEX_BASE_URL),
  GeolocationToken: new GeneratedIndex.GeolocationTokenApi(
    undefined,
    API_INDEX_BASE_URL
  ),
  DiscountBucketLoadingProgress:
    new GeneratedIndex.DiscountBucketLoadingProgressApi(
      undefined,
      API_INDEX_BASE_URL
    )
};

const API_BACKOFFICE_BASE_URL = `${API_DOMAIN}/backoffice/v1`;

const BackofficeApi = {
  Agreement: new GeneratedBackoffice.AgreementApi(
    undefined,
    API_BACKOFFICE_BASE_URL
  ),
  Discount: new GeneratedBackoffice.DiscountApi(
    undefined,
    API_BACKOFFICE_BASE_URL
  ),
  Document: new GeneratedBackoffice.DocumentApi(
    undefined,
    API_BACKOFFICE_BASE_URL
  ),
  Exports: new GeneratedBackoffice.ExportsApi(
    undefined,
    API_BACKOFFICE_BASE_URL
  ),
  AttributeAuthority: new GeneratedBackoffice.AttributeauthorityApi(
    undefined,
    API_BACKOFFICE_BASE_URL
  )
};

// 403 for a logged-in operator = terminated agreement (operator no longer
// allowed). Admin 403 is a normal error and must not trigger this handling.
const isOperatorForbidden = (error: unknown): boolean =>
  error instanceof AxiosError &&
  error.response?.status === 403 &&
  authenticationStore.get().currentSession.type === "user";

declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: {
      onError?: (error: AxiosError<unknown>) => void;
      skipErrorTooltip?: boolean;
    };
  }
}

// Generic error tooltip for API calls without a specific message. Skips 401
// (the user is redirected to login) and operator 403 (TerminatedModal).
export const showGenericErrorTooltip = (error: unknown): void => {
  const isUnauthorized =
    error instanceof AxiosError && error.response?.status === 401;
  if (isUnauthorized || isOperatorForbidden(error)) {
    return;
  }
  tooltipTriggerStore.get()?.({
    severity: Severity.DANGER,
    text: "Si è verificato un errore, riprova più tardi.",
    title: getErrorTitle(error)
  });
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Don't retry an operator 403: the agreement is terminated, retrying is
      // pointless and delays the TerminatedModal. Admin 403 still retries.
      retry: (failureCount, error) =>
        !isOperatorForbidden(error) && failureCount < 3
    }
  },
  queryCache: new QueryCache({
    // Operator 403 = terminated agreement: flag it in Redux to drive the ConfirmModal.
    // store/setForbidden imported lazily so common.ts has no top-level edge to
    // the Redux store, which would form a circular dependency
    // (store → agreementSlice → common → store) that crashes module init
    // depending on import order.
    onError: async (error, query) => {
      if (isOperatorForbidden(error)) {
        const { store } = await import("../store/store");
        const { setForbidden } = await import(
          "../store/agreement/agreementSlice"
        );
        store.dispatch(setForbidden(true));
      }
      if (query.meta?.onError) {
        query.meta.onError(error as AxiosError<unknown>);
      } else if (!query.meta?.skipErrorTooltip) {
        showGenericErrorTooltip(error);
      }
    }
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (!mutation.options.onError) {
        showGenericErrorTooltip(error);
      }
    }
  })
});

type VariablesOf<AxiosParams extends Array<any>> = AxiosParams extends [
  RawAxiosRequestConfig?
]
  ? undefined
  : AxiosParams extends [(infer V)?, RawAxiosRequestConfig?]
    ? V
    : undefined;

type QueryKeyType<Params> = [string, string, string, Params];

type ReactQueryHelpers<Params, Result> = {
  method(params: Params, config?: RawAxiosRequestConfig): Promise<Result>;
  queryKey(params: Params): QueryKeyType<Params>;
  queryFn({ queryKey }: { queryKey: QueryKeyType<Params> }): Promise<Result>;
  mutationFn(params: Params): Promise<Result>;
  invalidateQueries(params: Partial<Params>): void;
  queryOptions(params: Params): {
    queryKey: QueryKeyType<Params>;
    queryFn({ queryKey }: { queryKey: QueryKeyType<Params> }): Promise<Result>;
  };
  useQuery(
    params: Params,
    options?: Omit<
      UseQueryOptions<Result, AxiosError<unknown>>,
      "queryKey" | "queryFn" | "meta"
    > & {
      onError?(error: AxiosError<unknown>): void;
      skipErrorTooltip?: boolean;
    }
  ): UseQueryResult<Result, AxiosError<unknown>>;
  useMutation(
    options?: Omit<
      UseMutationOptions<Result, AxiosError<unknown>, Params>,
      "mutationFn"
    >
  ): UseMutationResult<Result, AxiosError<unknown>, Params>;
};

function makeReactQuery<AxiosParams extends Array<any>, Result>(
  methodName: [string, string, string],
  axiosMethod: (
    ...params: AxiosParams
  ) => Promise<AxiosResponse<Result, unknown>>,
  getToken: () => string
) {
  const self: ReactQueryHelpers<VariablesOf<AxiosParams>, Result> = {
    async method(params, config) {
      try {
        const configWithAuth = {
          ...(config ?? {}),
          headers: {
            ...(config?.headers ?? {}),
            Authorization: `Bearer ${getToken()}`
          }
        };
        const response = await axiosMethod(
          ...(params === undefined
            ? [configWithAuth]
            : ([params, configWithAuth] as any))
        );
        return response.data;
      } catch (error) {
        if (error instanceof AxiosError && error.response?.status === 401) {
          const data = authenticationStore.get();
          authenticationStore.deleteSession(data.currentSession);
          authenticationStore.setCurrentSession({ type: "none" });
          // eslint-disable-next-line functional/immutable-data
          window.location.href = "/";
        }
        // 403 on Index = terminated agreement (operator no longer allowed).
        // Handled in the UI via the ConfirmModal, which reads the query cache.
        throw error;
      }
    },
    queryKey(params) {
      return [...methodName, params] as QueryKeyType<VariablesOf<AxiosParams>>;
    },
    queryFn({ queryKey: [, , , params] }) {
      return self.method(params);
    },
    mutationFn(params) {
      return self.method(params);
    },
    invalidateQueries(params) {
      return queryClient.invalidateQueries({
        queryKey: self.queryKey(params as VariablesOf<AxiosParams>) as any
      });
    },
    queryOptions(params) {
      return {
        queryKey: self.queryKey(params),
        queryFn: self.queryFn
      };
    },
    useQuery(params, { onError, skipErrorTooltip, ...options } = {}) {
      return reactQueryUseQuery({
        ...options,
        meta: { onError, skipErrorTooltip },
        queryKey: self.queryKey(params),
        queryFn: ({ queryKey }) =>
          self.queryFn({
            queryKey: queryKey as QueryKeyType<VariablesOf<AxiosParams>>
          })
      });
    },
    useMutation(options) {
      return reactQueryUseMutation({
        ...(options as Record<string, never>),
        mutationFn: self.mutationFn
      });
    }
  };
  return self;
}

function makeReactQueries<
  Methods extends Record<string, (...params: any) => Promise<any>>
>(
  queryKeyNameLevel1: string,
  queryKeyNameLevel2: string,
  methods: Methods,
  getToken: () => string
): {
  [M in keyof Methods]: ReactQueryHelpers<
    VariablesOf<Parameters<Methods[M]>>,
    Awaited<ReturnType<Methods[M]>>
  >;
} {
  return Object.fromEntries(
    Object.getOwnPropertyNames(Object.getPrototypeOf(methods)).map(
      methodName => [
        methodName,
        makeReactQuery(
          [queryKeyNameLevel1, queryKeyNameLevel2, methodName],
          (...args) => methods[methodName](...args),
          getToken
        )
      ]
    )
  ) as any;
}

function mapApiMethods<
  Obj extends {
    [K in keyof Obj]: {
      [I in keyof Obj[K]]: (
        ...params: Array<any>
      ) => Promise<AxiosResponse<any, any>>;
    };
  }
>(
  queryKeyNameLevel1: string,
  obj: Obj,
  getToken: () => string
): {
  [K in keyof Obj]: {
    [M in keyof Obj[K]]: ReactQueryHelpers<
      VariablesOf<Parameters<Obj[K][M]>>,
      Awaited<ReturnType<Obj[K][M]>>["data"]
    >;
  };
} {
  return Object.fromEntries(
    Object.entries(obj as any).map(([key, value]) => [
      key,
      makeReactQueries(queryKeyNameLevel1, key, value as any, getToken)
    ])
  ) as any;
}

export const remoteData = {
  Public: mapApiMethods("Public", PublicApi, () => ""),
  Index: mapApiMethods("Index", IndexApi, authenticationStore.getMerchantToken),
  Backoffice: mapApiMethods(
    "Backoffice",
    BackofficeApi,
    authenticationStore.getAdminToken
  )
};
