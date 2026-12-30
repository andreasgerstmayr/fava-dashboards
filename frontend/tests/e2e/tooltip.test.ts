import { expect, test } from "@playwright/test";

test("formatTooltip() matches native echarts tooltip", async ({ page }) => {
  await page.goto("http://127.0.0.1:5000/beancount/extension/FavaDashboards/?dashboard=cash-flow&time=2022-01");
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".MuiCircularProgress-root")).toHaveCount(0);
  await expect(page.locator(".MuiSkeleton-root")).toHaveCount(0);

  const chart = page
    .getByRole("heading", { name: "Income and Expenses" })
    .locator("xpath=following::div[@_echarts_instance_][1]");
  const canvas = chart.locator("canvas").first();
  const tooltip = chart.locator(":scope > div").filter({ hasText: "Savings" });
  await canvas.hover();
  await expect(tooltip).toBeVisible();
  const actual = await tooltip.innerHTML();

  // Render the example ledger's rounded January amounts with ECharts' native formatter.
  await page.addScriptTag({ path: "node_modules/echarts/dist/echarts.js" });
  const expected = await page.evaluate(() => {
    const { echarts } = window;
    const host = document.body.appendChild(document.createElement("div"));
    const reference = echarts.init(host, undefined, { width: 600, height: 300 });
    const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
    reference.setOption({
      animation: false,
      color: ["#3daf46", "#af3d3d", "#3daf46"],
      tooltip: { trigger: "axis", textStyle: { color: "inherit" }, valueFormatter: usd.format },
      xAxis: { type: "category", data: ["2022-01-01 00:00:00"] },
      yAxis: {},
      series: [
        { type: "line", name: "Income", data: [10479] },
        { type: "line", name: "Expenses", data: [7658] },
        { type: "line", name: "Savings", data: [2822] },
      ],
    });
    reference.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: 0 });
    return host.lastElementChild!.innerHTML;
  });
  expect(expected).toContain("Income");
  expect(expected).toContain("$10,479");
  expect(actual).toBe(expected);
});
