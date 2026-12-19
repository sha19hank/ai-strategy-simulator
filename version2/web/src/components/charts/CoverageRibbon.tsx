"use client";

import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import type { CoverageRibbonPoint } from "@/lib/types";
import { EChart } from "./EChart";

export function CoverageRibbon({ points }: { points: CoverageRibbonPoint[] }) {
  const option = useMemo<EChartsOption>(() => {
    const years = points.map((p) => `FY${p.fy}`);
    const data = points.map((p) => {
      const provisional = p.status !== "audited";
      return {
        value: p.count,
        itemStyle: provisional
          ? {
              color: "#f59e0b",
              decal: {
                symbol: "rect",
                dashArrayX: [1, 0],
                dashArrayY: [3, 4],
                rotation: Math.PI / 4,
                color: "rgba(255,255,255,0.65)",
              },
            }
          : { color: "#0f766e" },
      };
    });

    return {
      animationDuration: 550,
      aria: { enabled: true, decal: { show: true } },
      grid: { left: 48, right: 20, top: 28, bottom: 38 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [];
          const p = arr[0] as { dataIndex: number } | undefined;
          if (!p) return "";
          const row = points[p.dataIndex];
          return [
            `<strong>FY${row.fy} (${row.status})</strong>`,
            `Companies: ${row.count}`,
            `Coverage vs peak: ${(row.coverage_ratio * 100).toFixed(1)}%`,
          ].join("<br/>");
        },
      },
      xAxis: {
        type: "category",
        data: years,
        axisLine: { lineStyle: { color: "#e2e7ef" } },
        axisLabel: { color: "#4a576d", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        axisLabel: { color: "#718096", fontSize: 11 },
        splitLine: { lineStyle: { color: "#f1f4f8" } },
      },
      series: [
        {
          type: "bar",
          barWidth: "56%",
          data,
          label: {
            show: true,
            position: "top",
            fontSize: 10,
            color: "#4a576d",
          },
        },
      ],
    };
  }, [points]);

  return <EChart option={option} height={270} />;
}
