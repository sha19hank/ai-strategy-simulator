"use client";

import type { EChartsOption } from "echarts";
import { useMemo } from "react";
import { EChart } from "./EChart";

interface LmdiWaterfallProps {
  y0: number;
  y1: number;
  roe0: number;
  roe1: number;
  atPp: number;
  pmPp: number;
  emPp: number;
}

export function LmdiWaterfall({
  y0,
  y1,
  roe0,
  roe1,
  atPp,
  pmPp,
  emPp,
}: LmdiWaterfallProps) {
  const option = useMemo<EChartsOption>(() => {
    const s1 = roe0 + atPp;
    const s2 = s1 + pmPp;
    const base = [
      0,
      Math.min(roe0, s1),
      Math.min(s1, s2),
      Math.min(s2, roe1),
      0,
    ];
    const bars = [
      { value: Number(roe0.toFixed(2)), itemStyle: { color: "#475569" } },
      { value: Number(Math.abs(atPp).toFixed(2)), itemStyle: { color: atPp >= 0 ? "#0f766e" : "#b91c1c" } },
      { value: Number(Math.abs(pmPp).toFixed(2)), itemStyle: { color: pmPp >= 0 ? "#0f766e" : "#b91c1c" } },
      { value: Number(Math.abs(emPp).toFixed(2)), itemStyle: { color: emPp >= 0 ? "#0f766e" : "#b91c1c" } },
      { value: Number(roe1.toFixed(2)), itemStyle: { color: "#1d4ed8" } },
    ];
    const labels = [
      `${roe0.toFixed(2)}%`,
      `${atPp >= 0 ? "+" : ""}${atPp.toFixed(2)} pp`,
      `${pmPp >= 0 ? "+" : ""}${pmPp.toFixed(2)} pp`,
      `${emPp >= 0 ? "+" : ""}${emPp.toFixed(2)} pp`,
      `${roe1.toFixed(2)}%`,
    ];

    return {
      animationDuration: 600,
      grid: { left: 48, right: 20, top: 32, bottom: 38 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [];
          const p = arr[1] as { name: string; dataIndex: number } | undefined;
          if (!p) return "";
          return `<strong>${p.name}</strong><br/>${labels[p.dataIndex]}`;
        },
      },
      xAxis: {
        type: "category",
        data: [`FY${y0} ROE`, "Asset Turn", "PAT Margin", "Leverage", `FY${y1} ROE`],
        axisLine: { lineStyle: { color: "#e2e7ef" } },
        axisLabel: { color: "#4a576d", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        axisLabel: { color: "#718096", fontSize: 11, formatter: "{value}%" },
        splitLine: { lineStyle: { color: "#f1f4f8" } },
      },
      series: [
        {
          type: "bar",
          stack: "bridge",
          silent: true,
          itemStyle: { color: "transparent" },
          data: base.map((v) => Number(v.toFixed(2))),
        },
        {
          type: "bar",
          stack: "bridge",
          barWidth: "48%",
          data: bars,
          label: {
            show: true,
            position: "top",
            color: "#141c2b",
            fontSize: 11,
            fontWeight: 600,
            formatter: (p: { dataIndex: number }) => labels[p.dataIndex],
          },
        },
      ],
    };
  }, [y0, y1, roe0, roe1, atPp, pmPp, emPp]);

  return <EChart option={option} height={290} />;
}
