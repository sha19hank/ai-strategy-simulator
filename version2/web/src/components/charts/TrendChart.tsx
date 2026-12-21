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
  comparisonPoints?: TrendPoint[];
  comparisonLabel?: string;
  regimeBreaks?: RegimeBreak[];
  showZoom?: boolean;
  height?: number;
}

const SHORT_BREAK_LABELS: Record<string, string> = {
  GST_ROLLOUT: "GST",
  CORP_TAX_CUT: "Tax cut",
  COVID_SURGE: "COVID",
  SECTOR_TROUGH: "Trough",
  TREASURY_DRIFT: "Treasury",
};

export function TrendChart({
  label,
  unit = "",
  points,
  comparisonPoints,
  comparisonLabel = "Industry",
  regimeBreaks = [],
  showZoom = true,
  height = 330,
}: TrendChartProps) {
  const option = useMemo<EChartsOption>(() => {
    const years = points.map((p) => `FY${p.fy}`);
    const values = points.map((p) =>
      p.value === null
        ? null
        : {
            value: Number(p.value.toFixed(3)),
            itemStyle: p.status === "provisional" ? { color: "#b45309" } : undefined,
          }
    );

    const visibleBreaks = regimeBreaks.filter((rb) => points.some((p) => p.fy === rb.fy));
    // Stagger vertical label distance so adjacent years (e.g. FY2020 & FY2021) NEVER collide
    const markLines = visibleBreaks.map((rb, idx) => {
      const short = SHORT_BREAK_LABELS[rb.code] ?? rb.label.split(" ")[0];
      const staggerRow = idx % 2 === 0 ? 4 : 18;
      return {
        xAxis: `FY${rb.fy}`,
        name: rb.label,
        lineStyle: { color: "#cbd5e1", type: "dashed" as const, width: 1 },
        label: {
          show: true,
          formatter: short,
          color: "#475569",
          backgroundColor: "rgba(255,255,255,0.88)",
          padding: [2, 5],
          borderRadius: 4,
          fontSize: 10,
          position: "end" as const,
          distance: staggerRow,
        },
      };
    });

    const breakByFy = new Map(visibleBreaks.map((rb) => [rb.fy, rb]));

    const series: EChartsOption["series"] = [
      {
        name: label,
        type: "line",
        smooth: true,
        symbolSize: 7,
        lineStyle: { width: 2.5, color: "#1d4ed8" },
        itemStyle: { color: "#1d4ed8" },
        areaStyle: comparisonPoints
          ? undefined
          : {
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
    ];

    if (comparisonPoints) {
      const byFy = new Map(comparisonPoints.map((p) => [p.fy, p.value]));
      series.push({
        name: comparisonLabel,
        type: "line",
        smooth: true,
        symbolSize: 6,
        lineStyle: { width: 2, type: "dashed", color: "#64748b" },
        itemStyle: { color: "#64748b" },
        data: points.map((p) => {
          const cv = byFy.get(p.fy);
          return cv == null ? null : Number(cv.toFixed(3));
        }),
      });
    }

    return {
      animationDuration: 500,
      grid: {
        left: 52,
        right: 24,
        top: comparisonPoints ? 74 : 52,
        bottom: showZoom ? 64 : 36,
      },
      legend: comparisonPoints
        ? {
            top: 0,
            right: 8,
            itemGap: 16,
            textStyle: { color: "#4a576d", fontSize: 11 },
          }
        : undefined,
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "cross" },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [];
          if (!arr.length) return "";
          const first = arr[0] as { dataIndex: number; axisValue: string };
          const row = points[first.dataIndex];
          const lines = [`<strong>${first.axisValue}${row?.status === "provisional" ? " (provisional)" : ""}</strong>`];
          for (const item of arr as Array<{ seriesName: string; value: number | null; marker: string }>) {
            const val = item.value == null ? "n/a" : `${Number(item.value).toFixed(2)}${unit}`;
            lines.push(`${item.marker} ${item.seriesName}: <strong>${val}</strong>`);
          }
          if (arr.length === 2) {
            const a = (arr[0] as { value: number | null }).value;
            const b = (arr[1] as { value: number | null }).value;
            if (a != null && b != null) {
              const gap = a - b;
              lines.push(
                `<span style="color:#64748b">Gap: ${gap >= 0 ? "+" : ""}${gap.toFixed(2)}${unit}</span>`
              );
            }
          }
          const rb = row ? breakByFy.get(row.fy) : undefined;
          if (rb) {
            lines.push(
              `<div style="margin-top:4px;padding-top:4px;border-top:1px solid #e2e7ef;color:#475569;font-size:11px;max-width:240px;white-space:normal"><strong>${rb.label}:</strong> ${rb.note}</div>`
            );
          }
          return lines.join("<br/>");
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
      series,
    };
  }, [label, unit, points, comparisonPoints, comparisonLabel, regimeBreaks, showZoom]);

  return <EChart option={option} height={height} />;
}
