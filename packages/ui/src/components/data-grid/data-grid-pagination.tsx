"use client"

// Opted out of React Compiler with the rest of the grid (see data-grid.tsx).
"use no memo"

import type { JSX, ReactNode } from "react"
import { useDataGrid } from "@workspace/ui/components/data-grid/data-grid"

import { cn } from "cn"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@workspace/ui/components/pagination"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Skeleton } from "@workspace/ui/components/skeleton"

interface DataGridPaginationProps {
  sizes?: number[]
  sizesInfo?: string
  sizesLabel?: string
  sizesDescription?: string
  sizesSkeleton?: ReactNode
  more?: boolean
  /** Page buttons the truncated middle shows; the row adds first, last and
   *  an ellipsis for each hidden stretch. Clamped to a minimum of 3. */
  moreLimit?: number
  info?: string
  infoSkeleton?: ReactNode
  className?: string
  rowsPerPageLabel?: string
  previousPageLabel?: string
  nextPageLabel?: string
  ellipsisText?: string
}

/**
 * One slot in the page row: a page button, or an ellipsis that jumps over the
 * pages it stands for.
 */
type DataGridPaginationItem =
  | { type: "page"; index: number }
  | { type: "ellipsis"; direction: "previous"; target: number }
  | { type: "ellipsis"; direction: "next"; target: number }

/**
 * The adaptive window: first page, the run around the current one, last page,
 * with an ellipsis standing in for each hidden stretch. It replaced fixed
 * BLOCKS (1-5, then 6-10) because a block never shows the last page, so on a
 * 50-page grid there was no way to reach the end - the primitive wires only
 * `previousPage()` / `nextPage()`, so there is no last-page arrow either.
 *
 * `limit` is `moreLimit`: how many page buttons the truncated middle shows.
 * At the default of 5 this emits exactly the same rows as the block version
 * did at `moreLimit: 5`, so the prop keeps both its meaning and its default.
 * An ellipsis never stands for a single page, because the early return covers
 * every count a full row could hold.
 */
function getDataGridPaginationItems(
  pageIndex: number,
  pageCount: number,
  limit: number
): DataGridPaginationItem[] {
  // Pages flanking the current one, per side. The run is rebuilt from it so
  // the count is always odd: an even `limit` would make the head and tail
  // rows one slot wider than the middle, and the footer would twitch as the
  // user pages through.
  const sibling = Math.max(0, Math.floor(((Math.floor(limit) || 3) - 3) / 2))
  const pages = sibling * 2 + 3

  // Two ellipses cost the width of two pages, so below this there is nothing
  // to gain by hiding any.
  if (pageCount <= pages + 2) {
    return Array.from({ length: pageCount }, (_, index) => ({
      type: "page" as const,
      index,
    }))
  }

  if (pageIndex <= sibling + 2) {
    return [
      ...Array.from({ length: pages }, (_, index) => ({
        type: "page" as const,
        index,
      })),
      { type: "ellipsis", direction: "next", target: pages },
      { type: "page", index: pageCount - 1 },
    ]
  }

  if (pageIndex >= pageCount - sibling - 3) {
    return [
      { type: "page", index: 0 },
      {
        type: "ellipsis",
        direction: "previous",
        target: pageCount - pages - 1,
      },
      ...Array.from({ length: pages }, (_, offset) => ({
        type: "page" as const,
        index: pageCount - pages + offset,
      })),
    ]
  }

  return [
    { type: "page", index: 0 },
    {
      type: "ellipsis",
      direction: "previous",
      target: pageIndex - sibling - 1,
    },
    ...Array.from({ length: sibling * 2 + 1 }, (_, offset) => ({
      type: "page" as const,
      index: pageIndex - sibling + offset,
    })),
    { type: "ellipsis", direction: "next", target: pageIndex + sibling + 1 },
    { type: "page", index: pageCount - 1 },
  ]
}

/**
 * A page button is square at one digit and grows from there, so the row does
 * not reflow when the count crosses 10 or 100. The floor is each style's own
 * `icon-sm` square, which is also its `sm` HEIGHT, so the numbers stay square
 * and keep the arrows' height. Hardcoding one value would be right in three
 * styles and wrong in five.
 */
const PAGE_BUTTON_WIDTH_CLASS = "min-w-7"

function DataGridPagination(props: DataGridPaginationProps): JSX.Element {
  const { i18n, table, recordCount, isLoading } = useDataGrid()

  const defaultProps: Partial<DataGridPaginationProps> = {
    sizes: [5, 10, 25, 50, 100],
    sizesSkeleton: <Skeleton className="h-8 w-44" />,
    moreLimit: 5,
    infoSkeleton: <Skeleton className="h-8 w-60" />,
    rowsPerPageLabel: i18n.labels.rowsPerPage,
    previousPageLabel: i18n.labels.previousPage,
    nextPageLabel: i18n.labels.nextPage,
    ellipsisText: i18n.labels.paginationEllipsis,
  }

  const mergedProps: DataGridPaginationProps = { ...defaultProps, ...props }

  const btnBaseClasses = "p-0 text-sm"
  const btnArrowClasses = btnBaseClasses + " rtl:transform rtl:rotate-180"
  const pageIndex = table.state.pagination.pageIndex
  const pageSize = table.state.pagination.pageSize
  const from = recordCount === 0 ? 0 : pageIndex * pageSize + 1
  const to = Math.min((pageIndex + 1) * pageSize, recordCount)
  const pageCount = table.getPageCount()

  // A supplied `info` keeps its placeholder-template contract; the default
  // routes through the i18n label function, where word order is free.
  const paginationInfo = mergedProps.info
    ? mergedProps.info
        .replaceAll("{from}", from.toString())
        .replaceAll("{to}", to.toString())
        .replaceAll("{count}", recordCount.toString())
    : i18n.labels.paginationInfo({ from, to, count: recordCount })

  const selectedCount = Object.keys(table.state.rowSelection || {}).filter(
    (k) => table.state.rowSelection[k]
  ).length

  const displayInfo =
    selectedCount > 0
      ? `${selectedCount} of ${recordCount} row(s) selected.`
      : paginationInfo

  const paginationItems = getDataGridPaginationItems(
    pageIndex,
    pageCount,
    mergedProps.moreLimit ?? 5
  )

  return (
    <div
      data-slot="data-grid-pagination"
      className={cn(
        "flex grow flex-col items-center justify-between gap-3 py-2 sm:flex-row sm:gap-2.5 sm:py-0",
        mergedProps.className
      )}
    >
      <div className="flex w-full items-center justify-between gap-2.5 sm:w-auto sm:justify-start">
        {isLoading ? (
          mergedProps.sizesSkeleton
        ) : (
          <>
            <div className="flex items-center gap-2.5">
              <div className="text-sm text-muted-foreground">
                {mergedProps.rowsPerPageLabel}
              </div>
              <Select
                value={`${pageSize}`}
                onValueChange={(value) => {
                  const newPageSize = Number(value)
                  table.setPageSize(newPageSize)
                }}
              >
                {/* w-fit with a min, never a fixed width: a fixed w-16 clipped
                    the value "100" by 1px at nova's paddings, while fit-content
                    grows the trigger for 3-digit sizes and the min keeps the
                    1-2 digit ones from collapsing narrower than 64px. */}
                <SelectTrigger
                  aria-label={mergedProps.rowsPerPageLabel}
                  className="w-fit min-w-16"
                  size="sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  align="start"
                  alignItemWithTrigger={false}
                  className="min-w-(--anchor-width)"
                >
                  {mergedProps.sizes?.map((size: number) => (
                    <SelectItem key={size} value={`${size}`}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="text-sm text-nowrap text-muted-foreground sm:hidden">
              {displayInfo}
            </div>
          </>
        )}
      </div>
      <div className="flex w-full items-center justify-center gap-2.5 sm:w-auto sm:justify-end">
        {isLoading ? (
          mergedProps.infoSkeleton
        ) : (
          <>
            <div className="hidden text-sm text-nowrap text-muted-foreground sm:block">
              {displayInfo}
            </div>
            {pageCount > 1 && (
              <Pagination className="mx-0 w-auto">
                <PaginationContent className="gap-1">
                  <PaginationItem>
                    <PaginationPrevious
                      onClick={() => table.previousPage()}
                      className={cn(
                        "cursor-pointer",
                        !table.getCanPreviousPage() &&
                          "pointer-events-none opacity-50"
                      )}
                    />
                  </PaginationItem>

                  {paginationItems.map((item) =>
                    item.type === "page" ? (
                      <PaginationItem key={`page-${item.index}`}>
                        <PaginationLink
                          isActive={pageIndex === item.index}
                          onClick={() => {
                            if (pageIndex !== item.index) {
                              table.setPageIndex(item.index)
                            }
                          }}
                          className="cursor-pointer"
                        >
                          {item.index + 1}
                        </PaginationLink>
                      </PaginationItem>
                    ) : (
                      <PaginationItem key={`ellipsis-${item.direction}`}>
                        <PaginationEllipsis
                          onClick={() => table.setPageIndex(item.target)}
                          className="cursor-pointer"
                        />
                      </PaginationItem>
                    )
                  )}

                  <PaginationItem>
                    <PaginationNext
                      onClick={() => table.nextPage()}
                      className={cn(
                        "cursor-pointer",
                        !table.getCanNextPage() &&
                          "pointer-events-none opacity-50"
                      )}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export { DataGridPagination, type DataGridPaginationProps }
