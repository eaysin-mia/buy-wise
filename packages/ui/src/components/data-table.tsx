"use client"

import * as React from "react"
import {
  DataGrid,
  DataGridContainer,
  useDataGrid,
  type DataGridFeatures,
  type DataGridTableInstance,
} from "@workspace/ui/components/data-grid/data-grid"
import { DataGridColumnVisibility } from "@workspace/ui/components/data-grid/data-grid-column-visibility"
import { DataGridPagination } from "@workspace/ui/components/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@workspace/ui/components/data-grid/data-grid-scroll-area"
import {
  DataGridTable,
  DataGridTableRowExpand,
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
} from "@workspace/ui/components/data-grid/data-grid-table"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
import { Spinner } from "@workspace/ui/components/spinner"
import type { ColumnDef, Table } from "@tanstack/react-table"
import {
  InboxIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  XIcon,
} from "lucide-react"
import { cn } from "@workspace/ui/lib/utils"

/* -------------------------------------------------------------------------------------------------
 * 1. Root DataTable Component
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableProps<
  TData extends object,
> extends React.ComponentProps<"div"> {
  /** The initialized TanStack / DataGrid table instance */
  table: DataGridTableInstance<TData> | Table<DataGridFeatures, TData>
  /** Total record count (for pagination and empty state calculations) */
  recordCount: number
  /** Whether the table data is actively loading or refetching */
  isLoading?: boolean
  /** Whether to render pagination controls at the bottom (defaults to true) */
  showPagination?: boolean
  /** Custom class for the table container box */
  containerClassName?: string
  /** Fallback title for the empty state */
  emptyTitle?: string
  /** Fallback description for the empty state */
  emptyDescription?: string
  /** Custom empty state node to override default */
  emptyState?: React.ReactNode
}

/**
 * Reusable DataTable container following official Shadcn UI and Base UI design system rules.
 * Encapsulates the DataGridProvider context root, overflow-safe scroll container,
 * accessibility empty states, and standard pagination.
 */
export function DataTable<TData extends object>({
  table,
  recordCount,
  isLoading = false,
  showPagination = true,
  containerClassName,
  emptyTitle = "No results found",
  emptyDescription = "There are no entries matching your current filters.",
  emptyState,
  className,
  children,
  ...props
}: DataTableProps<TData>) {
  return (
    <DataGrid
      table={table as unknown as DataGridTableInstance<TData>}
      recordCount={recordCount}
      isLoading={isLoading}
      emptyMessage={
        emptyState || (
          <DataTableEmpty
            title={emptyTitle}
            description={emptyDescription}
            className="py-6"
          />
        )
      }
      tableLayout={{
        rowBorder: true,
        headerBorder: true,
        headerBackground: false,
      }}
      tableClassNames={{
        header: "bg-muted/50",
        headerRow: "border-b border-border hover:bg-transparent",
      }}
    >
      <div
        data-slot="data-table-root"
        className={cn("flex flex-col gap-4", className)}
        {...props}
      >
        {children}

        <div className="flex w-full flex-col gap-3">
          <DataTableContent className={containerClassName} />

          {showPagination && <DataGridPagination />}
        </div>
      </div>
    </DataGrid>
  )
}

/* -------------------------------------------------------------------------------------------------
 * 2. Header Compound Components
 * -----------------------------------------------------------------------------------------------*/

export function DataTableHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="data-table-header"
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className
      )}
      {...props}
    />
  )
}

export function DataTableTitle({
  className,
  ...props
}: React.ComponentProps<"h2">) {
  return (
    <h2
      data-slot="data-table-title"
      className={cn(
        "font-heading text-lg font-semibold tracking-tight text-foreground",
        className
      )}
      {...props}
    />
  )
}

export function DataTableDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="data-table-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export function DataTableActions({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="data-table-actions"
      className={cn("flex flex-wrap items-center gap-2", className)}
      {...props}
    />
  )
}

/* -------------------------------------------------------------------------------------------------
 * 3. Toolbar Compound Components
 * -----------------------------------------------------------------------------------------------*/

export function DataTableToolbar({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="data-table-toolbar"
      className={cn(
        "flex flex-wrap items-start justify-between gap-2.5",
        className
      )}
      {...props}
    />
  )
}

export function DataTableToolbarGroup({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="data-table-toolbar-group"
      className={cn(
        "contents last:ms-auto sm:flex sm:flex-wrap sm:items-center sm:gap-2 first:sm:min-w-0 first:sm:flex-1 last:sm:shrink-0",
        className
      )}
      {...props}
    />
  )
}

export interface DataTableSearchProps extends Omit<
  React.ComponentProps<typeof InputGroupInput>,
  "value" | "onChange"
> {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  wrapperClassName?: string
}

export function DataTableSearch({
  value,
  onChange,
  placeholder = "Search...",
  wrapperClassName,
  className,
  ...props
}: DataTableSearchProps) {
  return (
    <InputGroup
      data-slot="data-table-search"
      className={cn("w-full sm:max-w-xs", wrapperClassName)}
    >
      <InputGroupAddon align="inline-start">
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={className}
        {...props}
      />
      {value && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            variant="ghost"
            onClick={() => onChange("")}
            aria-label="Clear search"
          >
            <XIcon />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}

export interface DataTableColumnVisibilityProps<TData extends object = any> {
  table?: Table<DataGridFeatures, TData>
  trigger?: React.ReactElement<Record<string, unknown>>
  className?: string
}

export function DataTableColumnVisibility<TData extends object = any>({
  table,
  trigger,
  className,
}: DataTableColumnVisibilityProps<TData>) {
  let resolvedTable = table
  if (!resolvedTable) {
    try {
      const grid = useDataGrid<TData>()
      resolvedTable = grid.table as unknown as Table<DataGridFeatures, TData>
    } catch {
      // Graceful fallback if used outside context
    }
  }

  if (!resolvedTable) return null

  return (
    <DataGridColumnVisibility
      table={resolvedTable}
      trigger={
        trigger ?? (
          <Button variant="outline" size="sm" className={className}>
            <SlidersHorizontalIcon data-icon="inline-start" />
            View
          </Button>
        )
      }
    />
  )
}

/* -------------------------------------------------------------------------------------------------
 * 4. Content, Loading & Empty Primitives
 * -----------------------------------------------------------------------------------------------*/

export interface DataTableContentProps extends Omit<
  React.ComponentProps<typeof DataGridContainer>,
  "children"
> {
  children?: React.ReactNode
}

export function DataTableContent({
  className,
  children,
  ...props
}: DataTableContentProps) {
  return (
    <DataGridContainer
      data-slot="data-table-container"
      className={cn(
        "overflow-hidden rounded-lg border border-border bg-card/40 shadow-xs",
        className
      )}
      {...props}
    >
      {children ?? (
        <DataGridScrollArea>
          <DataGridTable />
        </DataGridScrollArea>
      )}
    </DataGridContainer>
  )
}

export function DataTableEmpty({
  title = "No results found",
  description = "There are no entries matching your current filters.",
  action,
  className,
}: {
  title?: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div data-slot="data-table-empty" className={cn("py-8", className)}>
      <Empty>
        <EmptyMedia variant="icon">
          <InboxIcon />
        </EmptyMedia>
        <EmptyHeader>
          <EmptyTitle>{title}</EmptyTitle>
          <EmptyDescription>{description}</EmptyDescription>
        </EmptyHeader>
        {action && <EmptyContent>{action}</EmptyContent>}
      </Empty>
    </div>
  )
}

export function DataTableLoading({
  label = "Loading records...",
  className,
}: {
  label?: string
  className?: string
}) {
  return (
    <div
      data-slot="data-table-loading"
      className={cn(
        "flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground",
        className
      )}
    >
      <Spinner />
      <span>{label}</span>
    </div>
  )
}

/* -------------------------------------------------------------------------------------------------
 * 5. Column Helpers
 * -----------------------------------------------------------------------------------------------*/

/**
 * Creates a standard selection checkbox column for DataTable.
 */
export function createSelectColumn<TData extends object>(): ColumnDef<
  DataGridFeatures,
  TData
> {
  return {
    id: "select",
    header: () => <DataGridTableRowSelectAll />,
    cell: ({ row }) => <DataGridTableRowSelect row={row} />,
    size: 40,
    enableSorting: false,
    enableHiding: false,
    enableResizing: false,
  }
}

export {
  DataGridTableRowExpand,
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
}
