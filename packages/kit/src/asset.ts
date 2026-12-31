import { createContext, createElement, type ReactNode, useContext } from "react";
import { formatDay, formatMoney, formatNumber, formatPercent } from "./format.js";
import type { Context } from "./source.js";

const Asset = createContext<Context | null>(null);
/** Around everything that is drawn. unite does that by itself. */
export const AssetProvider = ({ value, children }: { value: Context; children?: ReactNode }) =>
  createElement(Asset.Provider, { value }, children);

/** What every component can ask for, however deep it is: the own company, the record, and how things are written. */
export function useAsset() {
  const context = useContext(Asset);
  if (!context) throw new Error("useAsset works only inside of a template");
  const { language, own } = context;
  return {
    ...context,
    /** The words in the language of the asset. */
    t: (de: string, en: string) => (language === "de" ? de : en),
    day: (day: string, style?: Parameters<typeof formatDay>[2]) =>
      formatDay(day, language, style, own.country),
    money: (cents: number, currency?: string) => formatMoney(cents, language, currency),
    number: (value: number, digits?: number) => formatNumber(value, language, digits),
    percent: (value: number) => formatPercent(value, language),
  };
}
