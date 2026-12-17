import { useContext, createContext, ReactElement, ReactNode } from "react";
import { AxiosError } from "axios";
import { makeStore } from "../utils/SimpleStore";

export interface TooltipContextProps {
  triggerTooltip: (action: TooltipProviderState) => void;
}

export interface TooltipProviderState {
  severity: Severity | undefined;
  text: string;
  title?: string;
}

export enum Severity {
  DANGER = "danger",
  WARNING = "warning",
  INFO = "info",
  SUCCESS = "success"
}

export const initialState = {
  severity: undefined,
  text: "",
  title: ""
};

export const TooltipContext = createContext<TooltipContextProps>({
  triggerTooltip: () => {}
});

export interface ProviderProps {
  children: ReactNode | ReactElement;
}

export const tooltipTriggerStore = makeStore<
  TooltipContextProps["triggerTooltip"] | undefined
>(undefined);

export const getErrorTitle = (error: unknown): string => {
  const status =
    error instanceof AxiosError ? error.response?.status : undefined;
  return status === undefined ? "Errore" : `Errore ${status}`;
};

export function useTooltip(): TooltipContextProps {
  const value = useContext(TooltipContext);
  if (!value) {
    throw new Error("useTooltip must be used within a TooltipProvider");
  }
  return value;
}
