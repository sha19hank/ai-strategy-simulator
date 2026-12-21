"use client";

import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import type { TwoLevelRow } from "@/lib/types";
import { EChart } from "./EChart";

const FACTOR_LABELS: Record<string, string> = {
  at: "Asset Turn.",
  pm: "PAT Margin",
  em: "Leverage",
  sum: "Total ΔROE",
};

export function TwoLevelAttributionChart({ rows }: { rows: TwoLevelRow[] }) {
  const option = useMemo<EChartsOption>(() => {
    const names = rows.map((r) => FACTOR_LABELS[r.factor] ?? r.factor);
    const indVals = rows.map((r) => Number(r.industry_pp.toFixed(2)));
    const specVals = rows.map((r) => Number(r.specific_pp.toFixed(2)));

    return {
      animationDuration: 550,
      grid: { left: 48, right: 20, top: 34, bottom: 34 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        valueFormatter: (v) => {
          const n = Math.abs(Number(v)) < 0.005 ? 0 : Number(v);
          return `${n > 0 ? "+" : ""}${n.toFixed(2)} pp`;
        },
      },
      legend: {
        top: 0,
        right: 0,
        textStyle: { color: "#4a576d", fontSize: 11 },
      },
      xAxis: {
        type: "category",
        data: names,
        axisLine: { lineStyle: { color: "#e2e7ef" } },
        axisLabel: { color: "#4a576d", fontSize: 10.5, interval: 0 },
      },
      yAxis: {
        type: "value",
        axisLabel: { color: "#718096", fontSize: 11, formatter: "{value} pp" },
        splitLine: { lineStyle: { color: "#f1f4f8" } },
      },
      series: [
        {
          name: "Industry moved",
          type: "bar",
          itemStyle: { color: "#64748b", borderRadius: [3, 3, 0, 0] },
          data: indVals,
        },
        {
          name: "Company moved",
          type: "bar",
          itemStyle: { color: "#1d4ed8", borderRadius: [3, 3, 0, 0] },
          data: specVals,
        },
      ],
    };
  }, [rows]);

  return <EChart option={option} height={240} />;
}
