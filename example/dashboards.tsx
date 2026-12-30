/// <reference path="./fava-dashboards.d.ts" />
import { BarSeriesOption, ECElementEvent } from "echarts";
import {
  Amount,
  defineConfig,
  EChartsPanel,
  EChartsSpec,
  Inventory,
  Ledger,
  Position,
  TableSpec,
  Variable,
} from "fava-dashboards";
import React from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */

const fullWidthGrid = { left: 104, right: 60 };

// Base colors from fava
const COLOR_PROFIT = "#3daf46";
const COLOR_LOSS = "#af3d3d";
// ECharts default palette
const COLOR_BLUE = "#5070dd";
const COLOR_ORANGE = "#ff994d";
// colors from https://mui.com/material-ui/getting-started/templates/dashboard/
const TREND_POSITIVE = (opacity = 1) => `hsla(120, 44%, 53%, ${opacity})`;
const TREND_NEGATIVE = (opacity = 1) => `hsla(0, 90%, 40%, ${opacity})`;

function getCurrencyFormatter(currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format;
}

function anyFormatter(formatter: (value: number) => string) {
  return (value: any) => (typeof value === "number" ? formatter(value) : String(value));
}

function formatTooltip(sections: { title?: string; rows: { marker: string; label: string; value: string }[] }[]) {
  const style = "font-size:14px;color:inherit;font-weight:400";
  const block = (content: string, gap = 0) =>
    `<div style="margin: ${gap}px 0 0;line-height:1;">${content}<div style="clear:both"></div></div>`;
  const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

  let html = "";
  for (const { title, rows } of sections) {
    const header = title ? `<div style="${style};line-height:1;">${escape(title)}</div>` : "";
    let body = "";
    for (const { marker, label, value } of rows) {
      const name = `<span style="${style};margin-left:2px">${escape(label)}</span>`;
      const amount = `<span style="float:right;margin-left:20px;font-size:14px;color:inherit;font-weight:900">${escape(value)}</span>`;
      body += block(block(marker + name + amount), body ? 10 : 0);
    }
    html += block(header + block(body, title ? 10 : 0), html ? 20 : 0);
  }
  return block(html);
}

function iterateMonths(dateFirst: string, dateLast: string) {
  const months = [];
  let [year, month] = dateFirst.split("-").map((x) => parseInt(x));
  const [lastYear, lastMonth] = dateLast.split("-").map((x) => parseInt(x));

  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    months.push({ year, month });
    if (month == 12) {
      year++;
      month = 1;
    } else {
      month++;
    }
  }
  return months;
}

function iterateYears(dateFirst: string, dateLast: string) {
  const years = [];
  let year = parseInt(dateFirst.split("-")[0]);
  const lastYear = parseInt(dateLast.split("-")[0]);

  for (; year <= lastYear; year++) {
    years.push(year);
  }
  return years;
}

// Count full months as 1 and prorate partial months by the fraction of calendar days covered.
// This gives February and March equal weight when both are complete.
function countMonths(ledger: Ledger): number {
  const first = new Date(ledger.dateFirst);
  const last = new Date(ledger.dateLast);
  const daysInMonth = (date: Date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();

  const months = (last.getUTCFullYear() - first.getUTCFullYear()) * 12 + last.getUTCMonth() - first.getUTCMonth() + 1;
  const before = (first.getUTCDate() - 1) / daysInMonth(first);
  const after = 1 - last.getUTCDate() / daysInMonth(last);
  return months - before - after;
}

type Row = Record<string, number | string>;

function fillMissingRows(rows: Row[], keyColumn: string, requiredKeys: string[], fallbackRow: Row): Row[] {
  const rowByKey = new Map(rows.map((row) => [row[keyColumn], row]));
  return requiredKeys.map((key) => rowByKey.get(key) ?? { ...fallbackRow, [keyColumn]: key });
}

function sumValue(dataset: { value: number }[]): number {
  return dataset.reduce((prev, cur) => prev + cur.value, 0);
}

type SunburstNode = {
  name?: string;
  value?: number;
  children: SunburstNode[];
};

type SankeyNode = { name: string; displayName?: string };
type SankeyLink = { source: string; target: string; value: number };
type SankeySpacer = { name: string; depth: number; value: number };
const SANKEY_SPACER = "__sankey-spacer-";
const SANKEY_COLORS = [
  "#1f77b4",
  "#ff7f0e",
  "#2ca02c",
  "#d62728",
  "#9467bd",
  "#8c564b",
  "#e377c2",
  "#7f7f7f",
  "#bcbd22",
  "#17becf",
];

function prepareSankeyLayout(nodes: SankeyNode[], links: SankeyLink[], foregroundColor: string) {
  const depths = new Map(nodes.map((node) => [node.name, 0]));
  for (let i = 0; i < nodes.length; i++) {
    for (const link of links) {
      depths.set(link.target, Math.max(depths.get(link.target) ?? 0, (depths.get(link.source) ?? 0) + 1));
    }
  }

  const spacers = new Map<string, SankeySpacer[]>();
  const routedLinks: any[] = [...links];
  links.forEach((link, linkIndex) => {
    const sourceDepth = depths.get(link.source) ?? 0;
    const targetDepth = depths.get(link.target) ?? sourceDepth + 1;
    const nodes = Array.from({ length: targetDepth - sourceDepth - 1 }, (_, index) => ({
      name: `${SANKEY_SPACER}${linkIndex}-${sourceDepth + index + 1}`,
      depth: sourceDepth + index + 1,
      value: link.value,
    }));
    if (!nodes.length) {
      return;
    }

    spacers.set(link.source, [...(spacers.get(link.source) ?? []), ...nodes]);
    const path = [link.source, ...nodes.map((node) => node.name), link.target];
    routedLinks.push(
      ...path.slice(1).map((target, index) => ({
        source: path[index],
        target,
        value: Number.EPSILON,
        lineStyle: { opacity: 0 },
        tooltip: { show: false },
      })),
    );
  });

  const maxDepth = Math.max(...depths.values());

  return {
    nodes: nodes.flatMap((node, index) => [
      {
        ...node,
        depth: depths.get(node.name) ?? 0,
        itemStyle: {
          color: SANKEY_COLORS[index % SANKEY_COLORS.length],
          borderColor: foregroundColor,
          borderWidth: 1,
        },
        label: { position: (depths.get(node.name) ?? 0) <= maxDepth / 2 ? ("right" as const) : ("left" as const) },
      },
      ...(spacers.get(node.name) ?? []).map((spacer) => ({
        ...spacer,
        itemStyle: { color: "transparent" },
        label: { show: false },
        tooltip: { show: false },
        emphasis: { disabled: true },
      })),
    ]),
    links: routedLinks,
  };
}

function buildAccountTree(rows: any[], valueFn: (row: any) => number, nameFn?: (parts: string[], i: number) => string) {
  nameFn = nameFn ?? ((parts, i) => parts.slice(0, i + 1).join(":"));

  const accountTree: SunburstNode = { children: [] };
  for (const row of rows) {
    const accountParts = row.account.split(":");
    let node = accountTree;
    for (let i = 0; i < accountParts.length; i++) {
      const account = nameFn(accountParts, i);
      let child = node.children.find((c) => c.name == account);
      if (!child) {
        child = { name: account, children: [], value: 0 };
        node.children.push(child);
      }

      child.value! += valueFn(row);
      node = child;
    }
  }
  return accountTree;
}

function StatChart(
  dataset: { date: string; value: number }[],
  lineColor: (opacity?: number) => string,
  text: string,
  textColor: string,
): EChartsSpec {
  return {
    grid: {
      top: 30,
      bottom: 0,
      left: 0,
      right: 0,
    },
    xAxis: {
      type: "time",
      show: false,
    },
    yAxis: {
      show: false,
    },
    dataset: {
      source: dataset,
    },
    series: [
      {
        type: "line",
        smooth: true,
        showSymbol: false,
        color: lineColor(),
        areaStyle: {
          origin: "start",
          color: {
            type: "linear",
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: lineColor(0.2) },
              { offset: 1, color: lineColor(0) },
            ],
          },
        },
        encode: { x: "date", y: "value" },
      },
    ],
    graphic: [
      {
        type: "text",
        top: 0,
        right: 0,
        style: {
          text,
          fontWeight: "bold",
          fontSize: 24,
          fill: textColor,
        },
      },
    ],
  };
}

function YearOverYearPanel(ledger: Ledger, currency: string, initialAccount: string, inflationAdjusted: boolean) {
  const [accountFilter, setAccountFilter] = React.useState(initialAccount);
  const [queryResult, setQueryResult] = React.useState<
    { year: number; account: string; value: Inventory }[] | undefined
  >(undefined);
  const [cpiResult, setCpiResult] = React.useState<{ year: number; index: number }[] | undefined>(undefined);

  React.useEffect(() => {
    ledger
      .query(
        `SELECT year, root(account, ${accountFilter.split(":").length + 1}) AS account, CONVERT(SUM(position), '${currency}', LAST(date)) AS value
         WHERE account ~ '^${accountFilter}(:|$)'
         GROUP BY account, year`,
      )
      .then(setQueryResult);
  }, [ledger, accountFilter, currency]);

  React.useEffect(() => {
    if (!inflationAdjusted || cpiResult !== undefined) {
      return;
    }
    ledger
      .query(
        `SELECT DISTINCT YEAR(date) as year, amount.number AS index
         FROM prices
         WHERE currency = 'CPI'
         ORDER BY date`,
      )
      .then(setCpiResult);
  }, [ledger, cpiResult, inflationAdjusted]);

  if (queryResult === undefined || (inflationAdjusted && cpiResult === undefined)) {
    return <span>Loading...</span>;
  }

  const currencyFormatter = getCurrencyFormatter(currency);
  const lastYear = Math.max(...queryResult.map((r) => r.year));
  const cpiYears = (cpiResult || []).map((c) => c.year);
  const cpiByYear: Record<number, number> = Object.fromEntries(
    (cpiResult || []).map(({ year, index }) => [year, index]),
  );
  function getInflation(year: number) {
    const inflation = cpiByYear[year];
    if (inflation !== undefined) {
      return inflation;
    }

    const fallbackYear = [...cpiYears].reverse().find((cpiYear) => cpiYear <= year);
    if (fallbackYear !== undefined) {
      return cpiByYear[fallbackYear];
    }

    throw new Error(
      `No Consumer Price Index (CPI) found for year ${year}. Please add a price directive '${year}-01-01 price CPI <index> USD' to your ledger.`,
    );
  }

  const dataset: Record<number, Record<string, number>> = {}; // ex. {2025: {"_date": 2025, "_sum": 8, "Expenses:Food": 5, "Expenses:Travel": 3}}
  const accounts = new Set<string>();
  for (const { year, account, value } of queryResult) {
    if (!(year in dataset)) {
      dataset[year] = { _date: year, _sum: 0 };
    }
    accounts.add(account);

    let amount = initialAccount === "Income" ? -(value[currency] ?? 0) : (value[currency] ?? 0);
    if (inflationAdjusted) {
      const inflation = getInflation(lastYear) / getInflation(year);
      amount *= inflation;
    }
    dataset[year][account] = amount;
    dataset[year]["_sum"] += amount;
  }

  const series: BarSeriesOption[] = [...accounts].sort().map((account) => ({
    type: "bar",
    name: account,
    stack: "total",
    encode: { x: account, y: "_date" },
    emphasis: {
      focus: "series",
    },
  }));

  // add synthetic series with value=0 and label=sum
  series.push({
    type: "bar",
    stack: "total",
    data: Object.keys(dataset).map((year) => [0, parseInt(year)]),
    label: {
      show: true,
      position: "right",
      formatter: ({ value }) => currencyFormatter(dataset[(value as [number, number])[1]]["_sum"]),
    },
    tooltip: {
      show: false,
    },
  });

  const option: EChartsSpec = {
    grid: { left: 48, right: 64, top: 0 },
    tooltip: {
      valueFormatter: anyFormatter(currencyFormatter),
    },
    legend: {
      bottom: 0,
    },
    xAxis: {
      axisLabel: {
        formatter: currencyFormatter,
      },
    },
    yAxis: {
      type: "category",
    },
    dataset: {
      source: Object.values(dataset).reverse(),
      // required because not every row contains all accounts
      dimensions: ["_date", ...accounts],
    },
    series,
    onClick: (event) => {
      // click on total label
      if (event.data && (event.data as [number, number])[0] === 0) {
        return;
      }

      const account = event.seriesName as string;
      if (accountFilter != account) {
        setAccountFilter(account);
      } else {
        const link = "../../account/{account}/?time={time}"
          .replace("{account}", account)
          .replace("{time}", (event.data as { _date: string })["_date"]);
        window.open(ledger.urlFor(link));
      }
    },
  };

  const accountParts = accountFilter.split(":");
  const breadcrumbs = accountParts.map((part, i) => {
    const account = accountParts.slice(0, i + 1).join(":");
    const handleClick = (event: any) => {
      event.preventDefault();
      setAccountFilter(account);
    };
    return (
      <a key={i} href="#" onClick={handleClick}>
        {part}
      </a>
    );
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px", height: "100%" }}>
      <div title="Press on a an account in the chart to zoom in">
        <strong>Account: </strong>
        {breadcrumbs.map((breadcrumb, i) => (
          <React.Fragment key={i}>
            {i > 0 && <span> &raquo; </span>}
            {breadcrumb}
          </React.Fragment>
        ))}
      </div>
      <div style={{ flexGrow: 1 }}>
        <EChartsPanel spec={option} />
      </div>
    </div>
  );
}

const currencyVariable: Variable = {
  name: "currency",
  label: "Currency",
  options: async ({ ledger }) => {
    return ledger.operatingCurrencies;
  },
};

export default defineConfig({
  dashboards: [
    {
      name: "Overview",
      variables: [currencyVariable],
      panels: [
        {
          title: "Assets 💰",
          description: "The line tracks the running total across asset accounts. The figure shows the latest balance.",
          width: "50%",
          height: "80px",
          link: "../../balance_sheet/",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const result = await ledger.query(
              `SELECT year, month, CONVERT(SUM(position), '${variables.currency}') AS value
               WHERE account ~ '^Assets:'
               GROUP BY year, month`,
            );
            let cumValue = 0;
            const dataset = result.map((row) => ({
              date: `${row.year}-${row.month}`,
              value: (cumValue += row.value[variables.currency]),
            }));
            const lastValue = dataset.length > 0 ? dataset[dataset.length - 1].value : 0;
            return StatChart(dataset, TREND_POSITIVE, currencyFormatter(lastValue), COLOR_PROFIT);
          },
        },
        {
          title: "Liabilities 💳",
          description: "The line tracks total debt by month. The figure shows the latest amount owed.",
          width: "50%",
          height: "80px",
          link: "../../balance_sheet/",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const result = await ledger.query(
              `SELECT year, month, CONVERT(SUM(position), '${variables.currency}') AS value
               WHERE account ~ '^Liabilities:'
               GROUP BY year, month`,
            );
            let cumValue = 0;
            const dataset = result.map((row) => ({
              date: `${row.year}-${row.month}`,
              value: (cumValue += -row.value[variables.currency]),
            }));
            const lastValue = dataset.length > 0 ? dataset[dataset.length - 1].value : 0;
            return StatChart(dataset, TREND_NEGATIVE, currencyFormatter(lastValue), COLOR_LOSS);
          },
        },
        {
          title: "Net Worth 💰",
          description:
            "Assets minus liabilities at month-end prices. Click a point to open that month’s balance sheet.",
          link: "../../balance_sheet/",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const result = await ledger.query(
              `SELECT year, month,
               CONVERT(LAST(balance), '${variables.currency}', DATE_TRUNC('month', FIRST(date)) + INTERVAL('1 month') - INTERVAL('1 day')) AS value
               WHERE account_sortkey(account) ~ '^[01]'
               GROUP BY year, month`,
            );
            const dataset = result.map((row) => ({
              date: `${row.year}-${row.month}`,
              value: row.value[variables.currency],
            }));
            return {
              tooltip: {
                trigger: "axis",
                valueFormatter: anyFormatter(currencyFormatter),
              },
              grid: fullWidthGrid,
              xAxis: {
                type: "time",
              },
              yAxis: {
                axisLabel: {
                  formatter: currencyFormatter,
                },
              },
              dataset: {
                source: dataset,
              },
              series: [
                {
                  type: "line",
                  smooth: true,
                  color: TREND_POSITIVE(),
                  areaStyle: {
                    origin: "start",
                    color: {
                      type: "linear",
                      x: 0,
                      y: 0,
                      x2: 0,
                      y2: 1,
                      colorStops: [
                        { offset: 0, color: TREND_POSITIVE(0.4) },
                        { offset: 1, color: TREND_POSITIVE(0) },
                      ],
                    },
                  },
                  encode: { x: "date", y: "value" },
                },
              ],
              onClick: (event) => {
                const [year, month] = (event.data as { date: string }).date.split("-");
                const link = "../../balance_sheet/?time={time}".replace("{time}", `${year}-${month.padStart(2, "0")}`);
                window.open(ledger.urlFor(link));
              },
            };
          },
        },
        {
          title: "Income vs. Expenses 💸",
          description:
            "Each month pairs income with spending by category. Expenses tagged #travel count only toward Travel.",
          height: "520px",
          link: "../../income_statement/",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const queries = [
              {
                bql: `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                      WHERE account ~ '^Income:'
                      GROUP BY year, month`,
                name: "Income",
                stack: "income",
                link: "../../account/Income/?time={time}",
              },
              {
                bql: `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                      WHERE account ~ '^Expenses:Housing:' AND NOT 'travel' IN tags
                      GROUP BY year, month`,
                name: "Housing",
                stack: "expenses",
                link: "../../account/Expenses:Housing/?filter=-#travel&time={time}",
              },
              {
                bql: `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                      WHERE account ~ '^Expenses:Food:' AND NOT 'travel' IN tags
                      GROUP BY year, month`,
                name: "Food",
                stack: "expenses",
                link: "../../account/Expenses:Food/?filter=-#travel&time={time}",
              },
              {
                bql: `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                      WHERE account ~ '^Expenses:Shopping:' AND NOT 'travel' IN tags
                      GROUP BY year, month`,
                name: "Shopping",
                stack: "expenses",
                link: "../../account/Expenses:Shopping/?filter=-#travel&time={time}",
              },
              {
                bql: `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                      WHERE account ~ '^Expenses:' AND 'travel' IN tags
                      GROUP BY year, month`,
                name: "Travel",
                stack: "expenses",
                link: "../../account/Expenses/?filter=#travel&time={time}",
              },
              {
                bql: `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                      WHERE account ~ '^Expenses:' AND NOT account ~ '^Expenses:(Housing|Food|Shopping):' AND NOT 'travel' IN tags
                      GROUP BY year, month`,
                name: "Other",
                stack: "expenses",
                link: '../../account/Expenses/?filter=all(-account:"^Expenses:(Housing|Food|Shopping)") -#travel&time={time}',
              },
            ];

            const months = iterateMonths(ledger.dateFirst, ledger.dateLast).map((m) => `${m.year}-${m.month}`);
            const results = await Promise.all(
              queries.map(async (query) => {
                const result = await ledger.query(query.bql);
                const dataset = result.map((row) => ({
                  date: `${row.year}-${row.month}`,
                  value: query.stack === "income" ? -row.value[variables.currency] : row.value[variables.currency],
                }));

                return {
                  name: query.name,
                  stack: query.stack,
                  // stacked barcharts show empty bars if the dataset contains "holes", therefore use fillMissingRows() here
                  dataset: fillMissingRows(dataset, "date", months, { value: 0 }),
                };
              }),
            );

            return {
              tooltip: {
                valueFormatter: anyFormatter(currencyFormatter),
              },
              legend: {
                bottom: 0,
              },
              grid: fullWidthGrid,
              xAxis: {
                type: "time",
              },
              yAxis: {
                axisLabel: {
                  formatter: currencyFormatter,
                },
              },
              dataset: results.map((r) => ({ source: r.dataset })),
              series: results.map((query, i) => ({
                type: "bar",
                name: query.name,
                stack: query.stack,
                datasetIndex: i,
                encode: { x: "date", y: "value" },
                emphasis: {
                  focus: "series",
                },
              })),
              onClick: (event) => {
                const query = queries.find((q) => q.name === event.seriesName);
                if (query) {
                  const [year, month] = (event.data as { date: string }).date.split("-");
                  const link = query.link.replace("{time}", `${year}-${month.padStart(2, "0")}`);
                  window.open(ledger.urlFor(link));
                }
              },
            };
          },
        },
      ],
    },
    {
      name: "Cash Flow",
      variables: [currencyVariable],
      panels: [
        {
          title: "Avg. Income per Month 💰",
          width: "33%",
          height: "100px",
          link: "../../account/Income/?r=changes",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const result = await ledger.query(
              `SELECT year, month, CONVERT(SUM(position), '${variables.currency}') AS value
               WHERE account ~ '^Income:'
               GROUP BY year, month`,
            );
            const dataset = result.map((row) => ({
              date: `${row.year}-${row.month}`,
              value: -(row.value[variables.currency] ?? 0),
            }));
            const avg = sumValue(dataset) / countMonths(ledger);
            return StatChart(dataset, TREND_POSITIVE, currencyFormatter(avg), COLOR_PROFIT);
          },
        },
        {
          title: "Avg. Expenses per Month 💸",
          width: "33%",
          height: "100px",
          link: "../../account/Expenses/?r=changes",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const result = await ledger.query(
              `SELECT year, month, CONVERT(SUM(position), '${variables.currency}') AS value
               WHERE account ~ '^Expenses:'
               GROUP BY year, month`,
            );
            const dataset = result.map((row) => ({
              date: `${row.year}-${row.month}`,
              value: row.value[variables.currency] ?? 0,
            }));
            const avg = sumValue(dataset) / countMonths(ledger);
            return StatChart(dataset, TREND_NEGATIVE, currencyFormatter(avg), COLOR_LOSS);
          },
        },
        {
          title: "Avg. Savings per Month ✨",
          width: "33%",
          height: "100px",
          link: "../../income_statement/",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const percentFormatter = new Intl.NumberFormat(undefined, { style: "percent" }).format;

            const income = await ledger.query(
              `SELECT year, month, CONVERT(SUM(position), '${variables.currency}') AS value
               WHERE account ~ '^Income:'
               GROUP BY year, month`,
            );
            const incomeDataset = income.map((row) => ({
              date: `${row.year}-${row.month}`,
              value: -(row.value[variables.currency] ?? 0),
            }));
            const avgIncome = sumValue(incomeDataset) / countMonths(ledger);

            const expenses = await ledger.query(
              `SELECT year, month, CONVERT(SUM(position), '${variables.currency}') AS value
               WHERE account ~ '^Expenses:'
               GROUP BY year, month`,
            );
            const expensesDataset = expenses.map((row) => ({
              date: `${row.year}-${row.month}`,
              value: row.value[variables.currency] ?? 0,
            }));
            const avgExpenses = sumValue(expensesDataset) / countMonths(ledger);

            const avgSavingsRate = avgIncome - avgExpenses;
            const avgSavingsRatePercent = avgIncome === 0 ? 0 : 1 - avgExpenses / avgIncome;
            const trend_color = avgSavingsRate >= 0 ? TREND_POSITIVE : TREND_NEGATIVE;

            const incomeMap = new Map<string, number>(incomeDataset.map(({ date, value }) => [date, value]));
            const expensesMap = new Map<string, number>(expensesDataset.map(({ date, value }) => [date, value]));
            const allDates = new Set([...incomeMap.keys(), ...expensesMap.keys()]);
            const savingsSeries = Array.from(allDates, (date) => ({
              date,
              value: (incomeMap.get(date) ?? 0) - (expensesMap.get(date) ?? 0),
            }));

            const text = `${currencyFormatter(avgSavingsRate)} (${percentFormatter(avgSavingsRatePercent)})`;
            const textColor = avgSavingsRate >= 0 ? COLOR_PROFIT : COLOR_LOSS;
            return StatChart(savingsSeries, trend_color, text, textColor);
          },
        },
        {
          title: "Income and Expenses 📈",
          description:
            "See how monthly savings change when you count durable purchases upfront, spread their cost over time, or exclude them. Toggle exceptional expenses separately.",
          height: "540px",
          link: "../../income_statement/",
          kind: "echarts",
          variables: [
            {
              name: "durablePurchases",
              label: "Durable purchases",
              display: "toggle",
              options: () => ["Immediate", "Depreciated", "Exclude"],
            },
            {
              name: "exceptionalExpenses",
              label: "Exceptional expenses",
              display: "toggle",
              options: () => ["Include", "Exclude"],
            },
          ],
          spec: async ({ ledger, variables }) => {
            const { currency } = variables;
            const currencyFormatter = getCurrencyFormatter(currency);
            const percentageFormatter = new Intl.NumberFormat(undefined, { style: "percent" }).format;
            const chargeFormatter = new Intl.NumberFormat(undefined, { style: "currency", currency });
            const withDepreciation = variables.durablePurchases === "Depreciated";
            const immediate = variables.durablePurchases === "Immediate";
            const includeExceptional = variables.exceptionalExpenses === "Include";

            const rows = await ledger.query<{
              year: number;
              month: number;
              income: boolean;
              total: Inventory;
            }>(`
              SELECT year, month, account ~ '^Income:' AS income,
                SUM(CONVERT(position, '${currency}', date)) AS total
              WHERE account ~ '^Income:' OR (account ~ '^Expenses:'
                AND (${includeExceptional} OR NOT 'exceptional' IN tags)
                AND (${immediate} OR 'exceptional' IN tags OR NOT 'durable' IN tags))
              GROUP BY 1, 2, 3`);

            function monthIndex({ year, month }: { year: number; month: number }) {
              return year * 12 + month - 1;
            }

            function parseLifetimeMonths(depreciationPeriod: string | null) {
              const match = String(depreciationPeriod ?? "4y")
                .trim()
                .match(/^([1-9]\d*)y$/i);
              const months = Number(match?.[1]) * 12;
              if (!Number.isSafeInteger(months)) {
                throw new Error(
                  `Invalid dashboard_depreciate value "${depreciationPeriod}". Use a positive whole number of years, e.g. "4y".`,
                );
              }
              return months;
            }

            type DepreciationCharge = { description: string; charge: number };
            type ChargeTooltip = { marker: string; data: { charges: DepreciationCharge[] } };

            const period = iterateMonths(ledger.dateFirst, ledger.dateLast);
            const startMonth = monthIndex(period[0]);
            const months = period.map(({ year, month }) => ({
              date: `${year}-${String(month).padStart(2, "0")}`,
              depreciation: 0,
              newPurchases: 0,
              income: 0,
              expenses: 0,
            }));
            const monthlyCharges = period.map((): DepreciationCharge[] => []);
            for (const row of rows) {
              const month = months[monthIndex(row) - startMonth];
              const field = row.income ? "income" : "expenses";
              month[field] = (row.total[currency] ?? 0) * (row.income ? -1 : 1);
            }

            if (withDepreciation) {
              // Purchases before the selected period can still incur monthly charges.
              const purchases = await ledger.query<{
                description: string;
                year: number;
                month: number;
                depreciation_period: string | null;
                basis: Inventory;
              }>(
                `SELECT year, month, ANY_META('dashboard_depreciate') AS depreciation_period,
                   id, description, SUM(CONVERT(position, '${currency}', date)) AS basis
                 WHERE account ~ '^Expenses:' AND NOT 'exceptional' IN tags
                   AND 'durable' IN tags AND date <= ${ledger.dateLast}`,
                { time: "" },
              );
              for (const purchase of purchases) {
                const offset = monthIndex(purchase) - startMonth;
                const lifetime = parseLifetimeMonths(purchase.depreciation_period);
                const charge = (purchase.basis[currency] ?? 0) / lifetime;
                if (charge === 0) {
                  continue;
                }
                const description = purchase.description
                  .replace(" | ", " · ")
                  .replaceAll("&", "&amp;")
                  .replaceAll("<", "&lt;");
                const end = Math.min(months.length, offset + lifetime);
                for (let i = Math.max(0, offset); i < end; i++) {
                  const entry = months[i];
                  if (i === offset) {
                    entry.newPurchases++;
                  }
                  monthlyCharges[i].push({ description, charge });
                  entry.depreciation += charge;
                  entry.expenses += charge;
                }
              }
            }

            if (!rows.length && !monthlyCharges.some((charges) => charges.length)) {
              return { title: { text: "No income or expenses for this period" } };
            }

            const monthCount = countMonths(ledger);
            const averageIncome = months.reduce((sum, month) => sum + month.income, 0) / monthCount;
            const averageExpenses = months.reduce((sum, month) => sum + month.expenses, 0) / monthCount;
            const averageSavings = averageIncome - averageExpenses;
            const savingsRate = averageIncome === 0 ? 0 : averageSavings / averageIncome;
            const savingsText = `${currencyFormatter(averageSavings)} (${percentageFormatter(savingsRate)})`;
            const column = { width: 192, align: "right" as const };
            const amountStyle = { ...column, fontSize: 21, fontWeight: 600, lineHeight: 28 };
            const calendar = {
              type: "time" as const,
              axisTick: { show: false },
              axisLine: { show: false },
            };
            const scale = {
              axisLabel: { formatter: currencyFormatter },
              splitLine: { lineStyle: { type: "dashed" as const } },
            };
            return {
              color: [COLOR_PROFIT, COLOR_LOSS, COLOR_ORANGE],
              graphic: {
                type: "text",
                right: fullWidthGrid.right,
                top: 4,
                style: {
                  text: [
                    "{label|Avg. monthly income}{label|Avg. monthly expenses}{label|Avg. monthly savings}",
                    `{income|${currencyFormatter(averageIncome)}}{expenses|${currencyFormatter(averageExpenses)}}{savings|${savingsText}}`,
                  ].join("\n"),
                  rich: {
                    label: { ...column, fontSize: 12, fontWeight: 500, lineHeight: 20 },
                    income: { ...amountStyle, fill: COLOR_PROFIT },
                    expenses: { ...amountStyle, fill: COLOR_LOSS },
                    savings: { ...amountStyle, fill: averageSavings >= 0 ? COLOR_PROFIT : COLOR_LOSS },
                  },
                },
              },
              tooltip: {
                trigger: "axis",
                formatter: (params: any) => {
                  const { data, marker, color, axisValueLabel } = params[0];
                  const savings = data.income - data.expenses;
                  const dot = marker.replace(color, savings >= 0 ? COLOR_PROFIT : COLOR_LOSS);
                  const rows = [
                    ...params.map((p: any) => ({
                      marker: p.marker,
                      label: p.seriesName,
                      value: currencyFormatter(p.data[p.dimensionNames[p.encode.y[0]]]),
                      axisIndex: p.axisIndex,
                    })),
                    { marker: dot, label: "Savings", value: currencyFormatter(savings), axisIndex: 0 },
                  ];
                  rows.sort((a, b) => a.axisIndex - b.axisIndex); // show main chart before depreciation chart
                  return formatTooltip([{ title: axisValueLabel, rows }]);
                },
              },
              legend: {
                bottom: 0,
              },
              dataset: {
                source: months,
              },
              axisPointer: { link: [{ xAxisIndex: "all" }] }, // sync hover position
              ...(withDepreciation
                ? {
                    title: {
                      text: "Monthly depreciation",
                      top: "59.5%",
                      left: fullWidthGrid.left - 5,
                      textStyle: { fontSize: 14 },
                    },
                    grid: [
                      { ...fullWidthGrid, top: "16%", height: "36%" },
                      { ...fullWidthGrid, top: "67.5%", bottom: "13.5%" },
                    ],
                    xAxis: [
                      { ...calendar, axisLabel: { show: false } },
                      { ...calendar, gridIndex: 1 },
                    ],
                    yAxis: [scale, { ...scale, gridIndex: 1, splitNumber: 2 }],
                  }
                : {
                    grid: { ...fullWidthGrid, top: "16%", bottom: "13.5%" },
                    xAxis: calendar,
                    yAxis: scale,
                  }),
              series: [
                {
                  type: "line",
                  name: "Income",
                  smooth: true,
                  encode: { x: "date", y: "income" },
                },
                {
                  type: "line",
                  name: "Expenses",
                  smooth: true,
                  encode: { x: "date", y: "expenses" },
                },
                ...(withDepreciation
                  ? [
                      {
                        type: "line" as const,
                        name: "Depreciation",
                        markPoint: {
                          tooltip: {
                            trigger: "item" as const,
                            enterable: true,
                            confine: true,
                            extraCssText: "white-space:normal;max-width:90%;max-height:320px;overflow-y:auto",
                            formatter: (params: unknown) => {
                              const { marker, data } = params as ChargeTooltip;
                              const rows = data.charges.map(
                                ({ description, charge }) =>
                                  `<span>${marker}${description}</span><b style="text-align:right;font-weight:700;white-space:nowrap">${chargeFormatter.format(charge)}</b>`,
                              );
                              return `<div style="display:grid;grid-template-columns:1fr auto;column-gap:20px;overflow-wrap:anywhere">${rows.join("")}</div>`;
                            },
                          },
                          data: months
                            .map(({ date, depreciation, newPurchases }, i) => ({
                              name: date,
                              coord: [date, depreciation],
                              charges: monthlyCharges[i],
                              value: depreciation,
                              symbol: newPurchases ? "pin" : "circle",
                              symbolSize: newPurchases ? 38 : 9,
                              itemStyle: { color: newPurchases ? COLOR_BLUE : COLOR_ORANGE },
                              label: { show: !!newPurchases, formatter: `+${newPurchases}`, color: "#fff" },
                            }))
                            .filter((point) => point.charges.length),
                        },
                        encode: { x: "date", y: "depreciation" },
                        xAxisIndex: 1,
                        yAxisIndex: 1,
                        step: "end" as const,
                        areaStyle: { opacity: 0.12 },
                      },
                    ]
                  : []),
              ],
              onClick: (event) => {
                if (event.seriesName === "Depreciation") {
                  return;
                }
                const { date } = event.data as (typeof months)[number];
                window.open(ledger.urlFor(`../../income_statement/?time=${date}`));
              },
            };
          },
        },
        {
          title: "Monthly Income by Category 💰",
          description:
            "Average monthly income by source. Each ring shows a more detailed breakdown of the accounts inside it.",
          width: "50%",
          link: "../../account/Income/?r=changes",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const result = await ledger.query(
              `SELECT root(account, 4) AS account, CONVERT(SUM(position), '${variables.currency}') AS value
               WHERE account ~ '^Income:'
               GROUP BY account`,
            );

            const months = countMonths(ledger);
            const accountTree = buildAccountTree(
              result,
              (row) => -(row.value[variables.currency] ?? 0) / months,
              (parts, i) => parts[i],
            );
            // use click event on desktop, dblclick on mobile
            const clickEvt = window.screen.width < 800 ? "onDblClick" : "onClick";

            return {
              tooltip: {
                valueFormatter: anyFormatter(currencyFormatter),
              },
              series: [
                {
                  type: "sunburst",
                  radius: "100%",
                  label: {
                    minAngle: 20,
                  },
                  nodeClick: false,
                  data: accountTree.children[0]?.children ?? [],
                },
              ],
              [clickEvt]: (event: ECElementEvent) => {
                const account = "Income" + event.treePathInfo.map((i: any) => i.name).join(":");
                const link = "../../account/{account}/?r=changes".replace("{account}", account);
                window.open(ledger.urlFor(link));
              },
            };
          },
        },
        {
          title: "Monthly Expenses by Category 💸",
          description:
            "Average monthly spending by category. The outer ring breaks each category down into subaccounts.",
          width: "50%",
          link: "../../account/Expenses/?r=changes",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const result = await ledger.query(
              `SELECT root(account, 3) AS account, CONVERT(SUM(position), '${variables.currency}') AS value
               WHERE account ~ '^Expenses:'
               GROUP BY account`,
            );

            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const months = countMonths(ledger);
            const accountTree = buildAccountTree(
              result,
              (row) => (row.value[variables.currency] ?? 0) / months,
              (parts, i) => parts[i],
            );
            // use click event on desktop, dblclick on mobile
            const clickEvt = window.screen.width < 800 ? "onDblClick" : "onClick";

            return {
              tooltip: {
                valueFormatter: anyFormatter(currencyFormatter),
              },
              series: [
                {
                  type: "sunburst",
                  radius: "100%",
                  label: {
                    minAngle: 20,
                  },
                  nodeClick: false,
                  data: accountTree.children[0]?.children ?? [],
                },
              ],
              [clickEvt]: (event: ECElementEvent) => {
                const account = "Expenses" + event.treePathInfo.map((i: any) => i.name).join(":");
                const link = "../../account/{account}/?r=changes".replace("{account}", account);
                window.open(ledger.urlFor(link));
              },
            };
          },
        },
        {
          title: "Income Year-over-Year 💰",
          description:
            "Compare annual income by account, in nominal terms or at the latest year’s prices. Click a segment to explore subaccounts.",
          width: "50%",
          variables: [
            {
              name: "inflation",
              display: "toggle",
              options: () => ["nominal", "inflation adjusted"],
            },
          ],
          kind: "react",
          spec: ({ ledger, variables }) => {
            return YearOverYearPanel(
              ledger,
              variables.currency,
              "Income",
              variables.inflation === "inflation adjusted",
            );
          },
        },
        {
          title: "Expenses Year-over-Year 💸",
          description:
            "Compare annual spending by account, in nominal terms or at the latest year’s prices. Click a segment to explore subaccounts.",
          width: "50%",
          variables: [
            {
              name: "inflation",
              display: "toggle",
              options: () => ["nominal", "inflation adjusted"],
            },
          ],
          kind: "react",
          spec: ({ ledger, variables }) => {
            return YearOverYearPanel(
              ledger,
              variables.currency,
              "Expenses",
              variables.inflation === "inflation adjusted",
            );
          },
        },
        {
          title: "Savings Heatmap 💰",
          description:
            "Each row shows annual savings followed by monthly amounts. Green means income exceeded expenses. Red means spending exceeded income.",
          link: "../../income_statement/",
          kind: "echarts",
          spec: async ({ panel, ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const monthFormatter = new Intl.DateTimeFormat(undefined, { month: "short" }).format;
            const years = iterateYears(ledger.dateFirst, ledger.dateLast);

            const result = await ledger.query(
              `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
               WHERE account ~ '^(Income|Expenses):'
               GROUP BY year, month`,
            );

            // the beancount query only returns months where there was at least one matching transaction, therefore we group by month
            const monthly: Record<string, number> = {};
            const yearly: Record<number, number> = {};
            for (const row of result) {
              const savings = -(row.value[variables.currency] ?? 0);
              monthly[`${row.year}-${row.month}`] = savings;
              yearly[row.year] = (yearly[row.year] ?? 0) + savings;
            }

            const data: [string, number][] = [];
            for (const year of years) {
              data.push([`${year}`, yearly[year] ?? 0]);
              for (let month = 1; month <= 12; month++) {
                data.push([`${year}-${month}`, monthly[`${year}-${month}`] ?? 0]);
              }
            }
            const max = Math.max(...data.map(([label, val]) => (label.includes("-") ? Math.abs(val) : 0)));
            const maxRounded = Math.round(max * 100) / 100;

            panel.height = `${120 + years.length * 50}px`;
            return {
              tooltip: {
                position: "top",
                valueFormatter: anyFormatter(currencyFormatter),
              },
              grid: { ...fullWidthGrid, top: 20, bottom: 100 }, // space for visualMap
              xAxis: {
                type: "category",
              },
              yAxis: {
                type: "category",
              },
              visualMap: {
                min: -maxRounded,
                max: maxRounded,
                calculable: true, // show handles
                orient: "horizontal",
                left: "center",
                bottom: 0, // place visualMap at bottom of chart
                itemHeight: 400, // width
                inRange: {
                  color: ["#af3d3d", "#fff", "#3daf46"],
                },
                formatter: anyFormatter(currencyFormatter),
              },
              series: [
                {
                  type: "heatmap",
                  data: data.map(([label, value]) => {
                    if (!label.includes("-")) {
                      return ["Entire Year", label, value];
                    }

                    const [year, month] = label.split("-");
                    const monthLocale = monthFormatter(new Date(parseInt(year), parseInt(month) - 1, 1));
                    return [monthLocale, year, value];
                  }),
                  label: {
                    show: true,
                    formatter: (params: any) => currencyFormatter(params.data[2]),
                  },
                  emphasis: {
                    itemStyle: {
                      shadowBlur: 10,
                      shadowColor: "rgba(0, 0, 0, 0.5)",
                    },
                  },
                },
              ],
              onClick: (event) => {
                let time = data[event.dataIndex][0];
                if (time.includes("-")) {
                  const [year, month] = time.split("-");
                  time = `${year}-${month.padStart(2, "0")}`;
                }
                const link = "../../income_statement/?time={time}".replace("{time}", time);
                window.open(ledger.urlFor(link));
              },
            };
          },
        },
        {
          title: "Monthly Profit and Loss 📅",
          description:
            "Net profit is income minus expenses for the month. Net worth is assets minus liabilities at cost, adjusted for unrealized gains and losses.",
          height: "500px",
          kind: "table",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const months = iterateMonths(ledger.dateFirst, ledger.dateLast).map((m) => `${m.year}-${m.month}`);

            async function queryByMonth<T extends { year: number; month: number }>(
              query: string,
              valueFn: (row: T) => number,
              fill: "zero" | "cumulative" = "zero",
            ) {
              const rows = await ledger.query<T>(query);
              const byMonth = Object.fromEntries(rows.map((row) => [`${row.year}-${row.month}`, valueFn(row)]));

              let lastValue = 0;
              return Object.fromEntries(
                months.map((month) => {
                  switch (fill) {
                    case "zero":
                      return [month, byMonth[month] ?? 0];

                    case "cumulative":
                      if (month in byMonth) {
                        lastValue = byMonth[month];
                      }
                      return [month, lastValue];
                  }
                }),
              );
            }

            type Row = { year: number; month: number; value: Inventory };
            const [income, expenses, assets, liabilities, unrealizedGains] = await Promise.all([
              queryByMonth<Row>(
                `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                 WHERE account ~ '^Income:'
                 GROUP BY year, month`,
                (row) => -row.value[variables.currency],
              ),
              queryByMonth<Row>(
                `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                 WHERE account ~ '^Expenses:'
                 GROUP BY year, month`,
                (row) => row.value[variables.currency],
              ),
              queryByMonth<Row>(
                `SELECT year, month,
                 CONVERT(COST(LAST(balance)), '${variables.currency}', DATE_TRUNC('month', FIRST(date)) + INTERVAL('1 month') - INTERVAL('1 day')) AS value
                 WHERE account ~ '^Assets:'
                 GROUP BY year, month`,
                (row) => row.value[variables.currency],
                "cumulative",
              ),
              queryByMonth<Row>(
                `SELECT year, month,
                 CONVERT(COST(LAST(balance)), '${variables.currency}', DATE_TRUNC('month', FIRST(date)) + INTERVAL('1 month') - INTERVAL('1 day')) AS value
                 WHERE account ~ '^Liabilities:'
                 GROUP BY year, month`,
                (row) => -row.value[variables.currency],
                "cumulative",
              ),
              queryByMonth<{
                year: number;
                month: number;
                market_value: Inventory;
                book_value: Inventory;
              }>(
                `SELECT year, month,
                 CONVERT(LAST(balance),       '${variables.currency}', DATE_TRUNC('month', FIRST(date)) + INTERVAL('1 month') - INTERVAL('1 day')) AS market_value,
                 CONVERT(COST(LAST(balance)), '${variables.currency}', DATE_TRUNC('month', FIRST(date)) + INTERVAL('1 month') - INTERVAL('1 day')) AS book_value
                 WHERE account ~ '^(Assets|Liabilities):'
                 GROUP BY year, month`,
                (row) => row.market_value[variables.currency] - row.book_value[variables.currency],
                "cumulative",
              ),
            ]);

            return {
              sx: {
                "& .net_profit": {
                  backgroundColor: "#f5f5f5",
                  fontWeight: "bold",
                },
                "& .net_worth": {
                  backgroundColor: "#f0f0f0",
                  fontWeight: "bold",
                },
                "& .positive": {
                  color: COLOR_PROFIT,
                },
                "& .negative": {
                  color: COLOR_LOSS,
                },
              },
              disableColumnSorting: true,
              disableRowSelectionOnClick: true,
              columns: [
                { field: "name", minWidth: 180, headerName: "" },
                ...months.map((month) => ({
                  field: month,
                  type: "number" as const,
                  headerName: `${month.split("-")[0]}-${month.split("-")[1].padStart(2, "0")}`,
                  valueFormatter: currencyFormatter,
                })),
              ],
              getRowClassName: (params) => params.row.id,
              getCellClassName: (params) =>
                ["net_profit", "unrealized_gains"].includes(params.row.id) && params.field !== "name"
                  ? params.value >= 0
                    ? "positive"
                    : "negative"
                  : "",
              onCellClick: ({ id, field }) => {
                if (field === "name") {
                  return;
                }
                const [year, month] = field.split("-");
                const time = `${year}-${month.padStart(2, "0")}`;

                switch (id) {
                  case "income":
                  case "expenses":
                  case "net_profit":
                    window.open(ledger.urlFor("../../income_statement/?time={time}".replace("{time}", time)));
                    break;
                  case "assets":
                  case "liabilities":
                    window.open(
                      ledger.urlFor(`../../balance_sheet/?time={time}&conversion=at_cost`.replace("{time}", time)),
                    );
                    break;
                  case "unrealized_gains":
                  case "net_worth":
                    window.open(
                      ledger.urlFor("../../balance_sheet/?time={time}&conversion=at_value".replace("{time}", time)),
                    );
                    break;
                }
              },
              rows: [
                {
                  id: "income",
                  name: "Income",
                  ...income,
                },
                {
                  id: "expenses",
                  name: "Expenses",
                  ...expenses,
                },
                {
                  id: "net_profit",
                  name: "Net Profit",
                  ...Object.fromEntries(months.map((month) => [month, income[month] - expenses[month]])),
                },
                {
                  id: "assets",
                  name: "Assets",
                  ...assets,
                },
                {
                  id: "liabilities",
                  name: "Liabilities",
                  ...liabilities,
                },
                {
                  id: "unrealized_gains",
                  name: "Unrealized Gains",
                  ...unrealizedGains,
                },
                {
                  id: "net_worth",
                  name: "Net Worth",
                  ...Object.fromEntries(
                    months.map((month) => [month, assets[month] + unrealizedGains[month] - liabilities[month]]),
                  ),
                },
              ],
            };
          },
        },
      ],
    },
    {
      name: "Spending",
      variables: [currencyVariable],
      panels: [
        {
          title: "Monthly Money Flow 💸",
          description:
            "Follow average monthly income from its sources to expenses and any savings. Wider bands represent larger amounts. Raise the minimum to hide smaller flows.",
          height: "800px",
          link: "../../income_statement/",
          kind: "echarts",
          variables: [
            {
              name: "display",
              label: "Show",
              style: {
                width: 200,
              },
              options: () => ["Income and Expenses", "Income", "Expenses"],
            },
            {
              name: "threshold",
              label: "Minimum monthly flow",
              default: "10",
              style: {
                width: 140,
              },
              options: () => ["0", "10", "25", "50", "100", "500", "1000"],
            },
          ],
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const result = await ledger.query(
              `SELECT account, CONVERT(SUM(position), '${variables.currency}') AS value
               WHERE account ~ '^(Income|Expenses):'
               GROUP BY account`,
            );
            const months = countMonths(ledger);
            const valueThreshold = Number(variables.threshold); // skip nodes below this value

            const nodes: SankeyNode[] = [{ name: variables.display === "Expenses" ? "Expenses" : "Income" }];
            const links: SankeyLink[] = [];
            type Node = Required<SunburstNode> & { children: Node[] };
            function addNode(root: Node) {
              for (let node of root.children) {
                let label = node.name.split(":").pop();

                // skip over pass-through accounts
                while (node.children.length === 1) {
                  node = node.children[0];
                  label += ":" + node.name.split(":").pop();
                }

                // skip nodes below the threshold
                if (Math.abs(node.value) < valueThreshold) {
                  continue;
                }

                nodes.push({ name: node.name, displayName: label });
                if (node.name.startsWith("Income:")) {
                  links.push({ source: node.name, target: root.name, value: -node.value });
                } else {
                  links.push({
                    source:
                      root.name === "Expenses" && variables.display === "Income and Expenses" ? "Income" : root.name,
                    target: node.name,
                    value: node.value,
                  });
                }
                addNode(node);
              }
            }

            const accountTree = buildAccountTree(result, (row) => (row.value[variables.currency] ?? 0) / months);
            if (accountTree.children.length !== 2) {
              throw Error("No Income/Expense accounts found.");
            }
            for (const root of accountTree.children) {
              if (variables.display === "Income and Expenses" || root.name === variables.display) {
                addNode(root as Node);
              }
            }

            const savings =
              accountTree.children[0].name === "Income"
                ? -accountTree.children[0].value! - accountTree.children[1].value!
                : -accountTree.children[1].value! - accountTree.children[0].value!;
            if (variables.display === "Income and Expenses" && savings > 0) {
              nodes.push({ name: "Savings" });
              links.push({ source: "Income", target: "Savings", value: savings });
            }

            const foregroundColor = getComputedStyle(document.documentElement).color;
            const layout = prepareSankeyLayout(nodes, links, foregroundColor);

            return {
              animation: false,
              tooltip: {
                valueFormatter: anyFormatter(currencyFormatter),
              },
              series: [
                {
                  type: "sankey",
                  left: 5,
                  right: 5,
                  top: 5,
                  bottom: 5,
                  nodeWidth: 15,
                  data: layout.nodes,
                  links: layout.links,
                  label: {
                    color: foregroundColor,
                    formatter: (params: any) =>
                      `${params.data.displayName ?? params.name} ${currencyFormatter(params.value ?? 0)}`,
                  },
                  layoutIterations: 0,
                  lineStyle: {
                    color: "gradient",
                    opacity: 0.5,
                  },
                  emphasis: {
                    focus: "adjacency",
                  },
                },
              ],
              onClick: (event) => {
                const name = (event.data as { name?: string })?.name;
                if (!name || name === "Savings" || name.startsWith(SANKEY_SPACER)) {
                  return;
                }
                const link = "../../account/{account}/".replace("{account}", name);
                window.open(ledger.urlFor(link));
              },
            };
          },
        },
        {
          title: "Expenses by Type 🔁",
          description:
            "Each monthly bar counts expenses once. The #exceptional tag takes priority over #durable, then #recurring. Everything else counts as Everyday.",
          link: "../../income_statement/",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            // Each expense belongs to one series. Precedence is Exceptional → Durable → Recurring → Everyday.
            const queries = [
              {
                bql: `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                      WHERE account ~ '^Expenses:' AND 'recurring' IN tags AND NOT 'durable' IN tags AND NOT 'exceptional' IN tags
                      GROUP BY year, month`,
                name: "Recurring",
                link: "../../account/Expenses/?filter=#recurring -#durable -#exceptional&time={time}",
              },
              {
                bql: `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                      WHERE account ~ '^Expenses:' AND NOT 'recurring' IN tags AND NOT 'durable' IN tags AND NOT 'exceptional' IN tags
                      GROUP BY year, month`,
                name: "Everyday",
                link: "../../account/Expenses/?filter=-#recurring -#durable -#exceptional&time={time}",
              },
              {
                bql: `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                      WHERE account ~ '^Expenses:' AND 'durable' IN tags AND NOT 'exceptional' IN tags
                      GROUP BY year, month`,
                name: "Durable",
                link: "../../account/Expenses/?filter=#durable -#exceptional&time={time}",
              },
              {
                bql: `SELECT year, month, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
                      WHERE account ~ '^Expenses:' AND 'exceptional' IN tags
                      GROUP BY year, month`,
                name: "Exceptional",
                link: "../../account/Expenses/?filter=#exceptional&time={time}",
              },
            ];

            const months = iterateMonths(ledger.dateFirst, ledger.dateLast).map((m) => `${m.year}-${m.month}`);
            const results = await Promise.all(
              queries.map(async (query) => {
                const result = await ledger.query(query.bql);
                const dataset = result.map((row) => ({
                  date: `${row.year}-${row.month}`,
                  value: row.value[variables.currency],
                }));

                return {
                  name: query.name,
                  // stacked barcharts show empty bars if the dataset contains "holes", therefore use fillMissingRows() here
                  dataset: fillMissingRows(dataset, "date", months, { value: 0 }),
                };
              }),
            );

            return {
              tooltip: {
                valueFormatter: anyFormatter(currencyFormatter),
              },
              legend: {
                bottom: 0,
              },
              grid: fullWidthGrid,
              xAxis: {
                type: "time",
              },
              yAxis: {
                axisLabel: {
                  formatter: currencyFormatter,
                },
              },
              dataset: results.map((r) => ({ source: r.dataset })),
              series: queries.map((query, i) => ({
                type: "bar",
                name: query.name,
                stack: "expenses",
                datasetIndex: i,
                encode: { x: "date", y: "value" },
              })),
              onClick: (event) => {
                const query = queries.find((q) => q.name === event.seriesName);
                if (query) {
                  const [year, month] = (event.data as { date: string }).date.split("-");
                  const link = query.link.replace("{time}", `${year}-${month.padStart(2, "0")}`);
                  window.open(ledger.urlFor(link));
                }
              },
            };
          },
        },
        {
          title: "Daily Spending Calendar 📅",
          description:
            "Darker squares mark higher daily spending. The color scale tops out at the 95th percentile. Click a day to open its journal entries.",
          height: "450px",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const result = await ledger.query(
              `SELECT date, root(account, 2) AS account, CONVERT(SUM(position), '${variables.currency}', LAST(date)) AS value
              WHERE account ~ '^Expenses:'
              GROUP BY account, date`,
            );

            // dirty hack for dark mode fix for the calendar heatmap
            const storedThemeSetting = document.documentElement.style.colorScheme;
            const isDarkMode =
              storedThemeSetting == "dark" ||
              (window.matchMedia &&
                window.matchMedia("(prefers-color-scheme: dark)").matches &&
                storedThemeSetting != "light");
            const outerLineStyleColor = isDarkMode ? "lightgray" : "black";

            const amounts: Record<string, number> = {};
            const counts: Record<number, number> = {};

            let maxAmount = 0;
            for (const row of result) {
              if (isNaN(row.value[variables.currency])) {
                continue;
              }
              if (!amounts[row.date]) {
                amounts[row.date] = row.value[variables.currency];
              } else {
                amounts[row.date] += row.value[variables.currency];
              }
              maxAmount = Math.max(maxAmount, amounts[row.date]);

              const year = row.date.substring(0, 4);
              if (!counts[year]) {
                counts[year] = 1;
              } else {
                counts[year] += 1;
              }
            }
            const allValues = Object.values(amounts).sort((a, b) => a - b);
            const percentileValue = allValues[Math.floor(allValues.length * 0.95)];

            const maxScaleValue = percentileValue;

            let mostMentionedYearCounts = -1;
            for (const [_year, count] of Object.entries(counts)) {
              if (count > mostMentionedYearCounts) {
                mostMentionedYearCounts = count;
              }
            }

            let allYears = Object.keys(counts);
            allYears = allYears.slice(0, 3);
            const calendars = allYears.map((year, ind) => ({
              left: 80,
              right: 100,
              top: ind * 150,
              cellSize: [10, 15],
              range: year,
              splitLine: {
                lineStyle: {
                  color: outerLineStyleColor,
                },
              },
              itemStyle: {
                borderWidth: 0.5,
              },
              dayLabel: {
                firstDay: 1,
              },
              yearLabel: {
                show: true,
                margin: 40,
              },
            }));
            const seriesData = allYears.map((year, ind) => ({
              type: "heatmap" as const,
              coordinateSystem: "calendar" as const,
              calendarIndex: ind,
              data: Object.entries(amounts),
            }));

            return {
              tooltip: {
                position: "top",
                formatter: function (params: any) {
                  return (
                    params.data[0] +
                    ":<br/>" +
                    "<b style='font-weight: 700'>" +
                    params.data[1] +
                    ` ${variables.currency}` +
                    "</b>"
                  );
                },
              },
              visualMap: [
                {
                  min: 0,
                  max: maxScaleValue,
                  calculable: true,
                  orient: "vertical",
                  top: "middle",
                  right: 10,
                  itemHeight: 300,
                },
              ],
              calendar: calendars,
              series: seriesData,
              onClick: (event) => {
                const link = "../../journal/?time={time}"
                  .replace("{time}", (event.data as string[])[0])
                  .replace("{account}", "");
                window.open(ledger.urlFor(link));
              },
            };
          },
        },
        {
          title: "Durable and Exceptional Expenses",
          description:
            "Expenses tagged #durable or #exceptional, largest amounts first. Each amount uses the original currency.",
          kind: "table",
          spec: async ({ ledger }) => {
            type Row = {
              date: string;
              payee: string | null;
              narration: string;
              durable: boolean;
              position: Position;
            };
            const rows = await ledger.query<Row>(
              `SELECT date, payee, narration, NOT 'exceptional' IN tags AS durable, position
               WHERE account ~ '^Expenses:' AND ('durable' IN tags OR 'exceptional' IN tags)
               ORDER BY number DESC, date DESC`,
            );

            const table: TableSpec<Row> = {
              columns: [
                { field: "date", headerName: "Date", minWidth: 110 },
                {
                  field: "durable",
                  headerName: "Type",
                  minWidth: 140,
                  valueGetter: (_, row) => (row.durable ? "Durable" : "Exceptional"),
                },
                { field: "payee", headerName: "Payee", flex: 0.5 },
                { field: "narration", headerName: "Description", flex: 1 },
                {
                  field: "position",
                  headerName: "Amount",
                  align: "right",
                  headerAlign: "right",
                  minWidth: 200,
                  valueGetter: (_value, row) => row.position.units.number,
                  valueFormatter: (_value, row) =>
                    getCurrencyFormatter(row.position.units.currency)(row.position.units.number),
                },
              ],
              rows: rows.map((row, i) => ({ ...row, id: i })),
            };
            return table;
          },
        },
      ],
    },
    {
      name: "Wealth & Investments",
      variables: [currencyVariable],
      panels: [
        {
          title: "Portfolio Value 📈",
          description:
            "Compare month-end market value with book value for assets held in units other than the selected currency.",
          width: "50%",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const result = await ledger.query(
              `SELECT year, month,
               CONVERT(LAST(balance),       '${variables.currency}', DATE_TRUNC('month', FIRST(date)) + INTERVAL('1 month') - INTERVAL('1 day')) AS market_value,
               CONVERT(COST(LAST(balance)), '${variables.currency}', DATE_TRUNC('month', FIRST(date)) + INTERVAL('1 month') - INTERVAL('1 day')) AS book_value
               WHERE account ~ '^Assets:' AND currency != '${variables.currency}'
               GROUP BY year, month`,
            );
            const dataset = result.map((row) => ({
              date: `${row.year}-${row.month}`,
              market_value: row.market_value[variables.currency],
              book_value: row.book_value[variables.currency],
            }));
            return {
              tooltip: {
                trigger: "axis",
                valueFormatter: anyFormatter(currencyFormatter),
              },
              legend: {
                bottom: 0,
              },
              grid: { left: 72, right: 24 },
              xAxis: {
                type: "time",
              },
              yAxis: {
                axisLabel: {
                  formatter: currencyFormatter,
                },
              },
              dataset: {
                source: dataset,
              },
              series: [
                {
                  type: "line",
                  name: "Market Value",
                  smooth: true,
                  encode: { x: "date", y: "market_value" },
                },
                {
                  type: "line",
                  name: "Book Value",
                  smooth: true,
                  encode: { x: "date", y: "book_value" },
                },
              ],
              onClick: (event) => {
                const [year, month] = (event.data as { date: string }).date.split("-");
                const link = "../../balance_sheet/?time={time}".replace("{time}", `${year}-${month.padStart(2, "0")}`);
                window.open(ledger.urlFor(link));
              },
            };
          },
        },
        {
          title: "Portfolio Gains ✨",
          description:
            "Unrealized gains or losses at each month-end equal the portfolio’s market value minus its book value.",
          width: "50%",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const result = await ledger.query(
              `SELECT year, month,
               CONVERT(LAST(balance),       '${variables.currency}', DATE_TRUNC('month', FIRST(date)) + INTERVAL('1 month') - INTERVAL('1 day')) AS market_value,
               CONVERT(COST(LAST(balance)), '${variables.currency}', DATE_TRUNC('month', FIRST(date)) + INTERVAL('1 month') - INTERVAL('1 day')) AS book_value
               WHERE account ~ '^Assets:' AND currency != '${variables.currency}'
               GROUP BY year, month`,
            );
            const dataset = result.map((row) => ({
              date: `${row.year}-${row.month}`,
              value: row.market_value[variables.currency] - row.book_value[variables.currency],
            }));

            return {
              tooltip: {
                trigger: "axis",
                valueFormatter: anyFormatter(currencyFormatter),
              },
              grid: { left: 72, right: 24 },
              xAxis: {
                type: "time",
              },
              yAxis: {
                axisLabel: {
                  formatter: currencyFormatter,
                },
              },
              dataset: {
                source: dataset,
              },
              series: [
                {
                  type: "line",
                  smooth: true,
                },
              ],
            };
          },
        },
        {
          title: "Asset Allocation 🏦",
          description:
            "Each holding’s allocation percentages split its market value across categories such as equities and bonds. Hover to see each category’s value and share.",
          width: "50%",
          kind: "echarts",
          variables: [
            {
              name: "categories",
              display: "toggle",
              options: () => ["All assets", "Only investments"],
            },
          ],
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const filter = variables.categories == "Only investments" ? `AND currency != '${variables.currency}'` : "";
            const result = await ledger.query(
              `SELECT currency, CONVERT(SUM(position), '${variables.currency}') as market_value
               WHERE account_sortkey(account) ~ '^[01]' ${filter}
               GROUP BY currency
               ORDER BY market_value`,
            );

            let totalValue = 0;
            const root: SunburstNode = { children: [] };
            for (const row of result) {
              if (!row.market_value[variables.currency]) {
                continue;
              }

              const allocations = Object.entries(ledger.commodities[row.currency]?.meta ?? {}).filter(([k, _v]) =>
                k.startsWith("asset_allocation_"),
              ) as [string, number][];
              if (allocations.length === 0) {
                allocations.push(["asset_allocation_Unknown", 100]);
              }

              for (const [allocation, percentage] of allocations) {
                const parts = allocation.substring("asset_allocation_".length).split("_");
                let node = root;
                for (const part of parts) {
                  let child = node.children.find((c) => c.name == part);
                  if (!child) {
                    child = { name: part, children: [] };
                    node.children.push(child);
                  }
                  node = child;
                }

                const value = (percentage / 100) * row.market_value[variables.currency];
                node.value = (node.value ?? 0) + value;
                totalValue += value;
              }
            }

            return {
              tooltip: {
                formatter: ({ marker, name, value }: any) => {
                  const amount = `${currencyFormatter(value)} (${((value / totalValue) * 100).toFixed(0)}%)`;
                  return formatTooltip([{ rows: [{ marker, label: name, value: amount }] }]);
                },
              },
              series: [
                {
                  type: "sunburst",
                  radius: "100%",
                  label: {
                    rotate: "tangential",
                    minAngle: 20,
                  },
                  labelLayout: {
                    hideOverlap: true,
                  },
                  data: root.children,
                },
              ],
            };
          },
        },
        {
          title: "Asset Classes 🏦",
          description:
            "The inner ring groups holdings by asset class. The outer ring shows each holding’s market value. Hover to see its share of the total.",
          width: "50%",
          kind: "echarts",
          variables: [
            {
              name: "categories",
              display: "toggle",
              options: () => ["All assets", "Only investments"],
            },
          ],
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const filter = variables.categories == "Only investments" ? `AND currency != '${variables.currency}'` : "";
            const result = await ledger.query(
              `SELECT currency, CONVERT(SUM(position), '${variables.currency}') as market_value
               WHERE account_sortkey(account) ~ '^[01]' ${filter}
               GROUP BY currency
               ORDER BY market_value`,
            );

            let totalValue = 0;
            const assetClasses: Record<string, { name: string; children: { name: string; value: number }[] }> = {};
            for (const row of result) {
              if (!row.market_value[variables.currency]) {
                continue;
              }

              const ccy = row.currency;
              const value = row.market_value[variables.currency];
              const assetName = (ledger.commodities[ccy]?.meta.name ?? ccy) as string;
              const assetClass = (ledger.commodities[ccy]?.meta.asset_class ?? "unknown") as string;
              if (!(assetClass in assetClasses)) {
                assetClasses[assetClass] = { name: assetClass, children: [] };
              }
              assetClasses[assetClass].children.push({ name: assetName, value });
              totalValue += value;
            }

            return {
              tooltip: {
                formatter: ({ marker, name, value }: any) => {
                  const amount = `${currencyFormatter(value)} (${((value / totalValue) * 100).toFixed(0)}%)`;
                  return formatTooltip([{ rows: [{ marker, label: name, value: amount }] }]);
                },
              },
              series: [
                {
                  type: "sunburst",
                  radius: "100%",
                  label: {
                    minAngle: 3,
                    width: 170,
                    overflow: "truncate",
                  },
                  labelLayout: {
                    hideOverlap: true,
                  },
                  data: Object.values(assetClasses),
                },
              ],
            };
          },
        },
        {
          title: "Asset Classes Year-over-Year 🏦",
          description:
            "Each bar shows year-end market values by asset class. Liabilities reduce the balance of their class, so some segments can fall below zero.",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const years = iterateYears(ledger.dateFirst, ledger.dateLast);

            // This chart requires the balances grouped by year and currency.
            // Unfortunately the `balance` column does not support GROUP BY
            // (see https://groups.google.com/g/beancount/c/TfZJswxuIDA/m/psc2BkrBAAAJ)
            // therefore we need to run a separate query per year.
            const queries = await Promise.all(
              years.map((year) =>
                ledger.query(`SELECT currency,
                              CONVERT(SUM(position), '${variables.currency}', ${year}-12-31) as market_value
                              FROM CLOSE ON ${year + 1}-01-01
                              WHERE account_sortkey(account) ~ '^[01]'
                              GROUP BY currency`),
              ),
            );

            const amounts: Record<string, Record<string, number>> = {};
            const balances: Record<string, number> = {};
            for (let i = 0; i < years.length; i++) {
              const year = years[i];
              const query = queries[i];

              amounts[year] = {};
              for (const row of query) {
                if (!row.market_value[variables.currency]) {
                  continue;
                }

                const value = row.market_value[variables.currency];
                const assetClass = ledger.commodities[row.currency]?.meta.asset_class ?? "unknown";
                amounts[year][assetClass] = (amounts[year][assetClass] ?? 0) + value;
                balances[assetClass] = (balances[assetClass] ?? 0) + value;
              }
            }

            const assetClasses = Object.entries(balances)
              .sort(([, a], [, b]) => b - a)
              .map(([name]) => name);

            return {
              tooltip: {
                formatter: ({ marker, name, seriesName, value }: any) => {
                  const sum = Object.values(amounts[name]).reduce((prev, cur) => prev + cur, 0);
                  const amount = `${currencyFormatter(value)} (${((value / sum) * 100).toFixed(0)}%)`;
                  return formatTooltip([{ rows: [{ marker, label: seriesName, value: amount }] }]);
                },
              },
              legend: {
                bottom: 0,
              },
              grid: fullWidthGrid,
              xAxis: {
                data: years,
              },
              yAxis: {
                axisLabel: {
                  formatter: currencyFormatter,
                },
              },
              series: assetClasses.map((assetClass) => ({
                type: "bar",
                name: assetClass,
                stack: "assets",
                data: years.map((year) => amounts[year][assetClass] ?? 0),
              })),
            };
          },
        },
        {
          title: "Net Worth Projection 💰",
          description:
            "The dashed line projects net worth two years from the latest balance. It uses the average monthly change excluding transactions tagged #wedding or #weddinggift.",
          link: "../../balance_sheet/",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const projectYears = 2; // number of years to project

            const result = await ledger.query(
              `SELECT year, month,
               CONVERT(LAST(balance), '${variables.currency}', DATE_TRUNC('month', FIRST(date)) + INTERVAL('1 month') - INTERVAL('1 day')) AS value
               WHERE account_sortkey(account) ~ '^[01]'
               GROUP BY year, month`,
            );
            const resultDataset = result.map((row) => ({
              date: `${row.year}-${row.month}`,
              value: row.value[variables.currency],
            }));

            // ignore onetime income and expenses, for example winning the lottery or wedding expenses
            const resultEx = await ledger.query(
              `SELECT year, month,
               CONVERT(LAST(balance), '${variables.currency}', DATE_TRUNC('month', FIRST(date)) + INTERVAL('1 month') - INTERVAL('1 day')) AS value
               WHERE account_sortkey(account) ~ '^[01]' AND NOT 'wedding' IN tags AND NOT 'weddinggift' IN tags
               GROUP BY year, month`,
            );
            const resultExDataset = resultEx.map((row) => ({
              date: `${row.year}-${row.month}`,
              value: row.value[variables.currency],
            }));

            const resultExLast = resultEx[resultEx.length - 1];

            const finalAmount = result.length > 0 ? result.at(-1)!.value[variables.currency] : 0;
            const dateFirst = new Date(resultEx[0].year, resultEx[0].month - 1, 1);
            const dateLast = new Date(new Date(resultExLast.year, resultExLast.month, 1).getTime() - 1);
            const days = (dateLast.getTime() - dateFirst.getTime()) / (1000 * 60 * 60 * 24) + 1;
            const totalDiff =
              (resultExLast.value[variables.currency] ?? 0) - (resultEx[0].value[variables.currency] ?? 0);
            const monthlyDiff = (totalDiff / days) * (365 / 12);

            const dateLastYear = dateLast.getFullYear();
            const dateLastMonth = dateLast.getMonth() + 1;
            const dateFirstStr = `${dateFirst.getFullYear()}-${dateFirst.getMonth() + 1}-1`;
            const dateProjectUntilStr = `${dateLastYear + projectYears}-${dateLastMonth}-1`;
            const months = iterateMonths(dateFirstStr, dateProjectUntilStr).map((m) => `${m.year}-${m.month}`);
            const lastMonthIdx = months.findIndex((m) => m === `${dateLastYear}-${dateLastMonth}`);

            const projection: Record<string, number> = {};
            let sum = finalAmount;
            for (let i = lastMonthIdx; i < months.length; i++) {
              projection[months[i]] = sum;
              sum += monthlyDiff;
            }

            return {
              tooltip: {
                trigger: "axis",
                valueFormatter: anyFormatter(currencyFormatter),
              },
              legend: {
                bottom: 0,
              },
              grid: fullWidthGrid,
              xAxis: {
                type: "time",
              },
              yAxis: {
                axisLabel: {
                  formatter: currencyFormatter,
                },
              },
              dataset: [{ source: resultDataset }, { source: resultExDataset }],
              series: [
                {
                  type: "line",
                  name: "Net Worth",
                  smooth: true,
                  connectNulls: true,
                  showSymbol: false,
                  datasetIndex: 0,
                  encode: { x: "date", y: "value" },
                },
                {
                  type: "line",
                  name: "Excluding onetime txns",
                  smooth: true,
                  connectNulls: true,
                  showSymbol: false,
                  datasetIndex: 1,
                  encode: { x: "date", y: "value" },
                },
                {
                  type: "line",
                  name: "Projection",
                  lineStyle: {
                    type: "dashed",
                  },
                  showSymbol: false,
                  data: months.map((month) => [month, projection[month]]),
                },
              ],
              onClick: (event) => {
                if (event.seriesName === "Projection") {
                  return;
                }
                const [year, month] = (event.data as { date: string }).date.split("-");
                const link = "../../balance_sheet/?time={time}".replace("{time}", `${year}-${month.padStart(2, "0")}`);
                window.open(ledger.urlFor(link));
              },
            };
          },
        },
      ],
    },

    {
      name: "Travel",
      variables: [currencyVariable],
      panels: [
        {
          title: "Annual Travel Costs 📅",
          description:
            "Each bar totals #travel expenses for the year in the trip tag. Each segment represents one trip, even if you paid for it in another year.",
          link: "../../income_statement/?filter=#travel",
          kind: "echarts",
          spec: async ({ ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const result = await ledger.query<{ tags: string[]; value: Amount }>(
              `SELECT tags, CONVERT(position, '${variables.currency}', date) AS value
               WHERE account ~ '^Expenses:' AND 'travel' IN tags
               ORDER BY date DESC`,
            );

            function parseTag(tags: string[]) {
              for (const tag of tags) {
                const m = tag.match(/-(\d{4})/);
                if (m) {
                  return { tag, year: parseInt(m[1]) };
                }
              }
              return { tag: "unknown", year: 0 };
            }

            const dataset: Record<number, Record<string, number>> = {}; // ex. {2025: {"_date": 2025, "_sum": 8, "trip-chicago-2025": 5, "trip-paris-2025": 3}}
            const tags: string[] = []; // sorted by the last transaction date of a tag
            for (const row of result) {
              const { tag, year } = parseTag(row.tags);
              if (!(year in dataset)) {
                dataset[year] = { _date: year, _sum: 0 };
              }
              if (!tags.includes(tag)) {
                tags.push(tag);
              }
              dataset[year][tag] = (dataset[year][tag] ?? 0) + row.value.number;
              dataset[year]["_sum"] += row.value.number;
            }

            const series: BarSeriesOption[] = [...tags].reverse().map((tag) => ({
              type: "bar",
              name: tag,
              stack: "total",
              encode: { x: "_date", y: tag },
              barMaxWidth: 100,
            }));

            // add synthetic series with value=0 and label=sum
            series.push({
              type: "bar",
              stack: "total",
              data: Object.keys(dataset).map((year) => [parseInt(year), 0]),
              label: {
                show: true,
                position: "top",
                formatter: ({ value }) => currencyFormatter(dataset[(value as [number, number])[0]]["_sum"]),
              },
              tooltip: {
                show: false,
              },
            });

            return {
              tooltip: {
                valueFormatter: anyFormatter(currencyFormatter),
              },
              grid: fullWidthGrid,
              xAxis: {
                type: "category",
              },
              yAxis: {
                axisLabel: {
                  formatter: currencyFormatter,
                },
              },
              dataset: {
                source: Object.values(dataset),
                // required because not every row contains all tags
                dimensions: ["_date", ...tags],
              },
              series,
              onClick: (event) => {
                const link = "../../account/Expenses/?filter=#{tag}".replace("{tag}", event.seriesName as string);
                window.open(ledger.urlFor(link));
              },
            };
          },
        },
        {
          title: "Cost per Trip ✈️",
          description:
            "Each bar totals #travel expenses for one trip tag, keeping repeat visits in different years separate. Click a bar to see the expenses.",
          height: "150px",
          link: "../../income_statement/?filter=#travel",
          kind: "echarts",
          spec: async ({ panel, ledger, variables }) => {
            const currencyFormatter = getCurrencyFormatter(variables.currency);
            const result = await ledger.query<{ tags: string[]; value: Amount }>(
              `SELECT tags, CONVERT(position, '${variables.currency}', date) AS value
               WHERE account ~ '^Expenses:' AND 'travel' IN tags
               ORDER BY date DESC`,
            );

            const tags: string[] = [];
            const amounts: Record<string, number> = {};
            for (const row of result) {
              const tag = row.tags.find((tag) => tag.match(/-\d{4}/)) ?? "unknown";
              if (!(tag in amounts)) {
                tags.push(tag);
                amounts[tag] = 0;
              }
              amounts[tag] += row.value.number;
            }

            const dataset = tags.map((tag) => ({ tag, value: amounts[tag] }));

            panel.height = `${20 + dataset.length * 30}px`;
            return {
              dataset: {
                source: dataset,
              },
              tooltip: {
                valueFormatter: anyFormatter(currencyFormatter),
              },
              grid: { ...fullWidthGrid, top: 10, bottom: 10 },
              xAxis: {
                type: "value",
                axisLabel: {
                  formatter: currencyFormatter,
                },
              },
              yAxis: {
                type: "category",
              },
              series: [
                {
                  type: "bar",
                  encode: { x: "value", y: "tag" },
                  label: {
                    show: true,
                    position: "right",
                    formatter: (params: any) => currencyFormatter(params.value.value),
                  },
                },
              ],
              onClick: (event) => {
                const link = "../../account/Expenses/?filter=#{tag}".replace("{tag}", event.name);
                window.open(ledger.urlFor(link));
              },
            };
          },
        },
      ],
    },
  ],
});
