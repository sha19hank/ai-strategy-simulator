"use client";

import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import type { RegimeBreak } from "@/lib/types";
import { EChart } from "./EChart";

interface TrendPoint {
  fy: number;
  value: number | null;
  status?: string;
}

interface TrendChartProps {
  label: string;
  unit?: string;
  points: TrendPoint[];
  regimeBreaks?: RegimeBreak[];
  showZoom?: boolean;
  height?: number;
}

export function TrendChart({
  label,
  unit = "",
  points,
  regimeBreaks = [],
  showZoom = true,
  height = 310,
}: TrendChartProps) {
  const option = useMemo<EChartsOption>(() => {
    const years = points.map((p) => `FY${p.fy}`);
    const values = points.map((p) =>
      p.value === null ? null : { value: Number(p.value.toFixed(3)), itemStyle: p.status === "provisional" ? { color: "#b45309" } : undefined }
    );
    const markLines = regimeBreaks
      .filter((rb) => points.some((p) => p.fy === rb.fy))
      .map((rb) => ({
        xAxis: `FY${rb.fy}`,
        lineStyle: { color: "#94a3b8", type: "dashed" as const, width: 1 },
        label: {
          show: true,
          formatter: rb.label,
          color: "#64748b",
          fontSize: 10,
          rotate: 0,
          position: "insideEndTop" as const,
        },
      }));

    return {
      animationDuration: 500,
      grid: { left: 52, right: 20, top: 32, bottom: showZoom ? 64 : 36 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "cross" },
        valueFormatter: (val) => (val == null ? "n/a" : `${Number(val).toFixed(2)}${unit}`),
      },
      xAxis: {
        type: "category",
        data: years,
        axisLine: { lineStyle: { color: "#e2e7ef" } },
        axisLabel: { color: "#4a576d", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        scale: true,
        axisLabel: { color: "#718096", fontSize: 11, formatter: `{value}${unit}` },
        splitLine: { lineStyle: { color: "#f1f4f8" } },
      },
      dataZoom: showZoom
        ? [
            { type: "inside" },
            {
              type: "slider",
              height: 18,
              bottom: 10,
              borderColor: "#e2e7ef",
              fillerColor: "rgba(29, 78, 216, 0.12)",
            },
          ]
        : [],
      series: [
        {
          name: label,
          type: "line",
          smooth: true,
          symbolSize: 7,
          lineStyle: { width: 2.5, color: "#1d4ed8" },
          itemStyle: { color: "#1d4ed8" },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(29, 78, 216, 0.14)" },
                { offset: 1, color: "rgba(29, 78, 216, 0.01)" },
              ],
            },
          },
          data: values,
          markLine: markLines.length ? { symbol: "none", silent: true, data: markLines } : undefined,
        },
      ],
    };
  }, [label, unit, points, regimeBreaks, showZoom]);

  return <EChart option={option} height={height} />;
}
