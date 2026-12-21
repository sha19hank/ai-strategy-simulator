"use client";

import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import { EChart } from "./EChart";

const LABELS: Record<string, string> = {
  data_completeness: "Completeness",
  benchmark_coverage: "Coverage",
  vintage: "Vintage",
  dispersion_source: "Dispersion",
  comparability: "Ref-class fit",
  robustness: "Robustness",
};

export function ConfidenceBarChart({ components }: { components: Record<string, number> }) {
  const option = useMemo<EChartsOption>(() => {
    const entries = Object.entries(components);
    const names = entries.map(([k]) => LABELS[k] ?? k);
    const values = entries.map(([, v]) => ({
      value: Number(v.toFixed(3)),
      itemStyle: {
        color: v < 0.3 ? "#b91c1c" : v < 0.6 ? "#b45309" : "#0f766e",
        borderRadius: [0, 4, 4, 0],
      },
    }));

    return {
      animationDuration: 500,
      grid: { left: 96, right: 32, top: 30, bottom: 26 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        valueFormatter: (v) => Number(v).toFixed(3),
      },
      xAxis: {
        type: "value",
        min: 0,
        max: 1,
        axisLabel: { color: "#718096", fontSize: 11 },
        splitLine: { lineStyle: { color: "#f1f4f8" } },
      },
      yAxis: {
        type: "category",
        data: names,
        inverse: true,
        axisLine: { lineStyle: { color: "#e2e7ef" } },
        axisLabel: { color: "#4a576d", fontSize: 11 },
      },
      series: [
        {
          type: "bar",
          barWidth: "56%",
          data: values,
          label: {
            show: true,
            position: "right",
            fontSize: 10,
            color: "#141c2b",
            formatter: (p: { value: unknown }) => Number(p.value).toFixed(2),
          },
          markLine: {
            symbol: "none",
            silent: true,
            lineStyle: { color: "#b91c1c", type: "dashed", width: 1.5 },
            label: {
              formatter: "Floor (0.30)",
              color: "#b91c1c",
              backgroundColor: "rgba(255,255,255,0.92)",
              padding: [2, 5],
              borderRadius: 4,
              fontSize: 10,
              fontWeight: 600,
              position: "start",
              distance: 6,
            },
            data: [{ xAxis: 0.3 }],
          },
        },
      ],
    };
  }, [components]);

  return <EChart option={option} height={240} />;
}
