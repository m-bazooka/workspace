# ADR-0005: shadcn/ui with Tailwind CSS for the component layer

- Status: Accepted
- Date: 2026-12-02

## Context

WorkSpace needs a polished, custom SaaS look (see the dashboard inspiration), accessible components, data-dense tables, forms with React Hook Form, and long-term maintainability.

## Decision

Use **shadcn/ui** (copy-in components built on Radix UI primitives) with **Tailwind CSS**, **TanStack Table** for data tables, and lucide icons.

## Comparison

| Criterion | shadcn/ui + Tailwind | Material UI | Mantine |
|-----------|---------------------|-------------|---------|
| Design flexibility | Highest: we own the component source | Material look by default; deep theming needed to escape it | Good theming, recognizable default style |
| Accessibility | Radix primitives: strong keyboard and ARIA behavior | Strong | Good |
| Component quality | High for primitives; complex widgets assembled by us | Very mature, broad | Broad, includes dates, notifications, rich hooks |
| Tables / complex data | TanStack Table (headless), we build the UI | MUI X Data Grid: powerful, advanced features paid | Mantine React Table (community) |
| Customization | Edit the file directly | Theme overrides and `sx` | Theme + Styles API |
| Maintainability | Components do not auto-update; we own upgrades | Library upgrades can be large | Frequent majors |
| Ecosystem | Very large, de facto default for new React SaaS | Very large, enterprise | Medium |
| Learning value | Learn Radix, Tailwind, composition, accessibility patterns | Learn the MUI API | Learn the Mantine API |

## Why shadcn/ui

The product needs a custom look, and owning component source teaches how accessible components are composed rather than only how a library API is called. TanStack Table is the most flexible table option and transferable knowledge. Tailwind keeps styling next to markup with a consistent design-token scale.

## Consequences

- More initial assembly for complex widgets (date picker, combobox, data table) than MUI or Mantine.
- Component code lives in `apps/web/src/components/ui/` and is reviewed like our own code.
- Tailwind utility classes make markup longer; mitigated by extracting components, not by custom CSS.
