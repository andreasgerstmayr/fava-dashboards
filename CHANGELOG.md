# Changelog

## v2.1.1 (2026-12-27)
* fix: ledger.accounts is empty [#211](https://github.com/andreasgerstmayr/fava-dashboards/pull/211) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))

## v2.1.0 (2026-12-05)
* Bump minimum Fava version to 1.31 and Python to 3.11 [#208](https://github.com/andreasgerstmayr/fava-dashboards/pull/208) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))

## v2.0.3 (2026-11-19)
* Support Fava 1.31 [#207](https://github.com/andreasgerstmayr/fava-dashboards/pull/207) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* example: migrate Sankey dashboard to ECharts, add display and threshold variables [#203](https://github.com/andreasgerstmayr/fava-dashboards/pull/203) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))

## v2.0.2 (2026-08-15)
* fix: support Fava 1.30.15 [#201](https://github.com/andreasgerstmayr/fava-dashboards/pull/201) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))

## v2.0.1 (2026-07-02)
* fix colors of sankey panel in dark mode [#196](https://github.com/andreasgerstmayr/fava-dashboards/pull/196) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* fix datagrid footer alignment [#193](https://github.com/andreasgerstmayr/fava-dashboards/pull/193) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))

## v2.0.0 (2026-06-08)

### Enhancements
* Dashboards are defined in dynamic TypeScript (`dashboards.tsx`) or JavaScript (`dashboards.jsx`) files
* Variables are available at both the dashboard and panel levels
* Panels now load concurrently
* Dashboards support interactive React panels
* Dashboards support custom ECharts themes
* The interface has been redesigned with Material UI
* The URL structure has been updated to use dashboard names, such as `/beancount/extension/FavaDashboards/?dashboard=income-and-expenses`, instead of numeric dashboard IDs

### Deprecations
* The `jinja2` panel type is now deprecated

Legacy `dashboards.yaml` configurations are migrated transparently and are expected to continue working.
The [convert_dashboards_yaml_to_tsx.py](/scripts/convert_dashboards_yaml_to_tsx.py) script provides a best-effort conversion of legacy `yaml` files to `tsx`.

## v2.0.0b8 (2026-05-08)
* fix: do not reuse Panel instance when switching dashboard [#187](https://github.com/andreasgerstmayr/fava-dashboards/pull/187) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))

## v2.0.0b7 (2026-03-16)
* example: add monthly PnL table [#183](https://github.com/andreasgerstmayr/fava-dashboards/pull/183) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* fix: correctly produce extension path with Fava prefixes [#181](https://github.com/andreasgerstmayr/fava-dashboards/pull/181) ([@BenjaminDebeerst](https://github.com/BenjaminDebeerst))
* fix: support .ts, .jsx, and .js extensions, and add dashboard example consisting of multiple files [#179](https://github.com/andreasgerstmayr/fava-dashboards/pull/179) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* feat: support .cjs and .mjs file extensions [#180](https://github.com/andreasgerstmayr/fava-dashboards/pull/180) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))

## v2.0.0b6 (2026-03-08)
* example: add interactive, inflation-adjusted income and expenses year-over-year charts [#172](https://github.com/andreasgerstmayr/fava-dashboards/pull/172) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* example: use dynamic height for savings heatmap [#175](https://github.com/andreasgerstmayr/fava-dashboards/pull/175) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* bump Fava dependency to v1.30.12 [#174](https://github.com/andreasgerstmayr/fava-dashboards/pull/174) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* avoid panel loading skeleton flicker when updating variables [#173](https://github.com/andreasgerstmayr/fava-dashboards/pull/173) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* chore: add React types, misc example changes [#171](https://github.com/andreasgerstmayr/fava-dashboards/pull/171) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))

## v2.0.0b5 (2026-02-12)
* dev: optionally specify ledger file in make dev [#140](https://github.com/andreasgerstmayr/fava-dashboards/pull/140) ([@Evernight](https://github.com/Evernight))
* fix: refresh panels if any filter changes [#169](https://github.com/andreasgerstmayr/fava-dashboards/pull/169) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* example: fix monthly income/expense/savings for months without transactions [#168](https://github.com/andreasgerstmayr/fava-dashboards/pull/168) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* add ty [#166](https://github.com/andreasgerstmayr/fava-dashboards/pull/166) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* update deps [#165](https://github.com/andreasgerstmayr/fava-dashboards/pull/165) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))

## v2.0.0b4 (2026-01-23)
* skip snapshot tests unless inside container [#163](https://github.com/andreasgerstmayr/fava-dashboards/pull/163) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* retain Fava filters when navigating from outside to plugin [#161](https://github.com/andreasgerstmayr/fava-dashboards/pull/161) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* refresh data if Fava filter changes [#160](https://github.com/andreasgerstmayr/fava-dashboards/pull/160) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))

## v2.0.0b3 (2026-01-15)
* migrate to `@tanstack/router` and URLs from `/beancount/extension/FavaDashboards/#/dashboards/income-and-expenses` to `/beancount/extension/FavaDashboards/?dashboard=income-and-expenses` [#143](https://github.com/andreasgerstmayr/fava-dashboards/pull/143) ([@andreasgerstmayr](https://github.com/andreasgerstmayr)).
  This resolves a bug when using [custom links with `/jump`](https://fava.pythonanywhere.com/example-beancount-file/help/features#custom-links-in-the-sidebar) in Fava.
* support custom ECharts themes [#129](https://github.com/andreasgerstmayr/fava-dashboards/pull/129) ([@Evernight](https://github.com/Evernight))
* add dashboards.yaml to dashboards.tsx conversion script [#151](https://github.com/andreasgerstmayr/fava-dashboards/pull/151) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* feat: support styling of variable selects [#147](https://github.com/andreasgerstmayr/fava-dashboards/pull/147) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* rename VariableDefinition to Variable [#145](https://github.com/andreasgerstmayr/fava-dashboards/pull/145) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* example: stack yearly travel chart [#135](https://github.com/andreasgerstmayr/fava-dashboards/pull/135) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* example: use dynamic panel height for travel destinations panel [#134](https://github.com/andreasgerstmayr/fava-dashboards/pull/134) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* example: add stacked Year-over-Year chart option [#132](https://github.com/andreasgerstmayr/fava-dashboards/pull/132) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* fix panel link href [#128](https://github.com/andreasgerstmayr/fava-dashboards/pull/128) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))
* fix links [#158](https://github.com/andreasgerstmayr/fava-dashboards/pull/158) ([@andreasgerstmayr](https://github.com/andreasgerstmayr))

## v2.0.0b2 (2025-12-14)
* support Fava 1.30.8

## v2.0.0b1 (2025-12-03)
### Added
* support dynamic, typed dashboards written in TypeScript (`dashboards.tsx`) or JavaScript (`dashboards.jsx`)
* variables per dashboard and per panel
* concurrent loading of panels
* new `react` panel kind

### Changed
* updated design using Material UI

### Removed
* the `jinja2` panel type is deprecated in TypeScript/JavaScript dashboards

Legacy `dashboards.yaml` configurations will be migrated transparently and are expected to work.

## v1.2.3 (2026-03-08)
* improve dashboard format detection to show an error when using `.ts[x]`, `.js[x]` in v1 (this format is only supported in v2+)

## v1.2.2 (2026-01-01)
* show error when using the new dashboard format (`.ts[x]`, `.js[x]`) in v1 (this format is only supported in v2+)

## v1.2.1 (2025-12-14)
* support Fava 1.30.8

## v1.2.0 (2025-10-15)
* upgrade echarts to v6.0.0

## v1.1.0 (2025-10-15)
* publish releases to [PyPI](https://pypi.org/project/fava-dashboards/)

## v1.0.0 (2023-03-08)
* initial version
