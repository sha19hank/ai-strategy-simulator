"use client";

import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import type { BoundedHhiPoint } from "@/lib/types";
import { EChart } from "./EChart";

export function BoundedHhiChart({ points }: { points: BoundedHhiPoint[] }) {
  const option = useMemo<EChartsOption>(() => {
    const years = points.map((p) => `FY${p.fy}`);
    const lower = points.map((p) => Number(p.hhi_lower.toFixed(1)));
    const band = points.map((p) => Number((p.hhi_upper - p.hhi_lower).toFixed(1)));

    return {
      animationDuration: 550,
      grid: { left: 52, right: 24, top: 32, bottom: 38 },
      tooltip: {
        trigger: "axis",
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [];
          const p = arr[0] as { dataIndex: number } | undefined;
          if (!p) return "";
          const row = points[p.dataIndex];
          return [
            `<strong>FY${row.fy}</strong>`,
            `Lower bound (panel): ${row.hhi_lower.toFixed(0)}`,
            `Upper bound (max): ${row.hhi_upper.toFixed(0)}`,
            `Panel coverage: ${row.panel_coverage_pct.toFixed(1)}% (${row.n_firms} firms)`,
          ].join("<br/>");
        },
      },
      legend: {
        top: 0,
        right: 0,
        textStyle: { color: "#4a576d", fontSize: 11 },
      },
      xAxis: {
        type: "category",
        data: years,
        axisLine: { lineStyle: { color: "#e2e7ef" } },
        axisLabel: { color: "#4a576d", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 1600,
        axisLabel: { color: "#718096", fontSize: 11 },
        splitLine: { lineStyle: { color: "#f1f4f8" } },
      },
      series: [
        {
          name: "Lower bound",
          type: "bar",
          stack: "hhi",
          barWidth: "52%",
          itemStyle: { color: "#1d4ed8", borderRadius: [0, 0, 2, 2] },
          data: lower,
        },
        {
          name: "Uncertainty range (to upper)",
          type: "bar",
          stack: "hhi",
          barWidth: "52%",
          itemStyle: { color: "#93c5fd", borderRadius: [3, 3, 0, 0] },
          data: band,
          markLine: {
            symbol: "none",
            silent: true,
            lineStyle: { color: "#b45309", type: "dashed", width: 1.5 },
            label: {
              formatter: "Moderate conc. threshold (1,500)",
              color: "#b45309",
              fontSize: 10,
              position: "insideEndTop",
            },
            data: [{ yAxis: 1500 }],
          },
        },
      ],
    };
  }, [points]);

  return <EChart option={option} height={290} />;
}
