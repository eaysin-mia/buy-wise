"use client"

import { useMemo, useState } from "react"
import {
  dataGridFeatures,
  type DataGridFeatures,
} from "@workspace/ui/components/data-grid/data-grid"
import { DataGridColumnHeader } from "@workspace/ui/components/data-grid/data-grid-column-header"
import { useDataGridFilter } from "@workspace/ui/components/data-grid/use-data-grid-filter"
import {
  DataTable,
  DataTableActions,
  DataTableColumnVisibility,
  DataTableHeader,
  DataTableSearch,
  DataTableTitle,
  DataTableToolbar,
  DataTableToolbarGroup,
  createSelectColumn,
} from "@workspace/ui/components/data-table"
import { Filters } from "@workspace/ui/components/filters/filters"
import type { FilterField } from "@workspace/ui/components/filters/filters-types"
import {
  ColumnDef,
  PaginationState,
  RowSelectionState,
  SortingState,
  useTable,
} from "@tanstack/react-table"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { cn } from "@workspace/ui/lib/utils"
import { DownloadIcon, EllipsisIcon, PlusIcon, Trash2Icon } from "lucide-react"

export interface UserRecord {
  id: string
  name: string
  email: string
  avatar: string
  role: "Admin" | "Manager" | "Developer" | "Designer" | "Analyst"
  status: "Active" | "Inactive" | "Pending"
  team: string
  joinedDate: string
  balance: number
}

const INITIAL_USERS: UserRecord[] = [
  {
    id: "usr_1",
    name: "Alex Morgan",
    email: "alex.morgan@example.com",
    avatar:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces",
    role: "Admin",
    status: "Active",
    team: "Engineering",
    joinedDate: "2024-01-12",
    balance: 4520.5,
  },
  {
    id: "usr_2",
    name: "Sarah Chen",
    email: "sarah.chen@example.com",
    avatar:
      "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop&crop=faces",
    role: "Developer",
    status: "Active",
    team: "Engineering",
    joinedDate: "2024-03-04",
    balance: 3120.0,
  },
  {
    id: "usr_3",
    name: "James Wilson",
    email: "james.wilson@example.com",
    avatar:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=faces",
    role: "Manager",
    status: "Active",
    team: "Product",
    joinedDate: "2024-02-18",
    balance: 8900.25,
  },
  {
    id: "usr_4",
    name: "Elena Rostova",
    email: "elena.r@example.com",
    avatar:
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=100&h=100&fit=crop&crop=faces",
    role: "Designer",
    status: "Pending",
    team: "Design",
    joinedDate: "2024-04-22",
    balance: 1450.0,
  },
  {
    id: "usr_5",
    name: "Marcus Vance",
    email: "marcus.v@example.com",
    avatar:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop&crop=faces",
    role: "Developer",
    status: "Inactive",
    team: "Engineering",
    joinedDate: "2023-06-11",
    balance: 0.0,
  },
  {
    id: "usr_6",
    name: "Priya Sharma",
    email: "priya.sharma@example.com",
    avatar:
      "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&h=100&fit=crop&crop=faces",
    role: "Analyst",
    status: "Active",
    team: "Operations",
    joinedDate: "2024-07-15",
    balance: 5670.8,
  },
  {
    id: "usr_7",
    name: "David Kim",
    email: "david.kim@example.com",
    avatar:
      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=100&h=100&fit=crop&crop=faces",
    role: "Developer",
    status: "Active",
    team: "Engineering",
    joinedDate: "2024-08-01",
    balance: 2800.0,
  },
  {
    id: "usr_8",
    name: "Emma Watson",
    email: "emma.watson@example.com",
    avatar:
      "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=100&h=100&fit=crop&crop=faces",
    role: "Manager",
    status: "Pending",
    team: "Growth",
    joinedDate: "2024-09-19",
    balance: 6200.4,
  },
  {
    id: "usr_9",
    name: "Liam O'Connor",
    email: "liam.oc@example.com",
    avatar:
      "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=100&h=100&fit=crop&crop=faces",
    role: "Designer",
    status: "Active",
    team: "Design",
    joinedDate: "2024-10-05",
    balance: 3950.0,
  },
  {
    id: "usr_10",
    name: "Chloe Bennett",
    email: "chloe.b@example.com",
    avatar:
      "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=100&h=100&fit=crop&crop=faces",
    role: "Analyst",
    status: "Inactive",
    team: "Operations",
    joinedDate: "2023-11-14",
    balance: 410.2,
  },
]

const filterFields: FilterField[] = [
  {
    id: "name",
    label: "Name",
    type: "text",
  },
  {
    id: "email",
    label: "Email",
    type: "text",
  },
  {
    id: "role",
    label: "Role",
    type: "select",
    options: [
      { label: "Admin", value: "Admin" },
      { label: "Manager", value: "Manager" },
      { label: "Developer", value: "Developer" },
      { label: "Designer", value: "Designer" },
      { label: "Analyst", value: "Analyst" },
    ],
  },
  {
    id: "status",
    label: "Status",
    type: "select",
    options: [
      { label: "Active", value: "Active" },
      { label: "Inactive", value: "Inactive" },
      { label: "Pending", value: "Pending" },
    ],
  },
  {
    id: "team",
    label: "Team",
    type: "select",
    options: [
      { label: "Engineering", value: "Engineering" },
      { label: "Product", value: "Product" },
      { label: "Design", value: "Design" },
      { label: "Operations", value: "Operations" },
      { label: "Growth", value: "Growth" },
    ],
  },
]

export function DataGridView() {
  const [data, setData] = useState<UserRecord[]>(INITIAL_USERS)
  const [searchTerm, setSearchTerm] = useState("")
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [columnVisibility, setColumnVisibility] = useState<
    Record<string, boolean>
  >({})
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 5,
  })
  const [sorting, setSorting] = useState<SortingState>([
    { id: "name", desc: false },
  ])

  // Instant client search across multiple properties
  const searchedData = useMemo(() => {
    if (!searchTerm.trim()) return data
    const term = searchTerm.toLowerCase().trim()
    return data.filter(
      (user) =>
        user.name.toLowerCase().includes(term) ||
        user.email.toLowerCase().includes(term) ||
        user.team.toLowerCase().includes(term) ||
        user.role.toLowerCase().includes(term)
    )
  }, [data, searchTerm])

  // Advanced ReUI Filters hook
  const { filteredData, filterProps } = useDataGridFilter({
    data: searchedData,
    fields: filterFields,
    onFilterChange: () =>
      setPagination((prev: PaginationState) => ({ ...prev, pageIndex: 0 })),
  })

  // ReUI standard column definitions
  const columns = useMemo<ColumnDef<DataGridFeatures, UserRecord>[]>(
    () => [
      createSelectColumn<UserRecord>(),
      {
        accessorKey: "name",
        size: 260,
        header: ({ column }) => (
          <DataGridColumnHeader column={column} title="User" />
        ),
        cell: ({ row }) => {
          const user = row.original
          return (
            <div className="flex min-w-0 items-center gap-3">
              <Avatar className="size-8 shrink-0">
                <AvatarImage src={user.avatar} alt={user.name} />
                <AvatarFallback>
                  {user.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")}
                </AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium text-foreground">
                  {user.name}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {user.email}
                </span>
              </div>
            </div>
          )
        },
      },
      {
        accessorKey: "role",
        size: 110,
        header: ({ column }) => (
          <DataGridColumnHeader column={column} title="Role" />
        ),
        cell: ({ row }) => (
          <span className="text-sm font-medium text-foreground">
            {row.original.role}
          </span>
        ),
      },
      {
        accessorKey: "team",
        size: 130,
        header: ({ column }) => (
          <DataGridColumnHeader column={column} title="Team" />
        ),
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {row.original.team}
          </span>
        ),
      },
      {
        accessorKey: "status",
        size: 110,
        header: ({ column }) => (
          <DataGridColumnHeader column={column} title="Status" />
        ),
        cell: ({ row }) => {
          const status = row.original.status
          return (
            <Badge
              variant={
                status === "Active"
                  ? "success"
                  : status === "Pending"
                    ? "warning"
                    : "secondary"
              }
            >
              {status}
            </Badge>
          )
        },
      },
      {
        accessorKey: "joinedDate",
        size: 130,
        header: ({ column }) => (
          <DataGridColumnHeader column={column} title="Joined" />
        ),
        cell: ({ row }) => (
          <span className="font-mono text-sm text-muted-foreground">
            {row.original.joinedDate}
          </span>
        ),
      },
      {
        accessorKey: "balance",
        size: 130,
        header: ({ column }) => (
          <DataGridColumnHeader
            column={column}
            title="Balance"
            className="justify-end"
          />
        ),
        cell: ({ row }) => (
          <span className="font-mono text-sm font-medium text-foreground tabular-nums">
            $
            {row.original.balance.toLocaleString("en-US", {
              minimumFractionDigits: 2,
            })}
          </span>
        ),
        meta: {
          headerClassName: "text-right",
          cellClassName: "text-right",
        },
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end pr-1">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-7"
                    aria-label="Row actions"
                  >
                    <EllipsisIcon className="size-4" />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem>View profile</DropdownMenuItem>
                <DropdownMenuItem>Edit details</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => {
                    setData((prev) =>
                      prev.filter((u) => u.id !== row.original.id)
                    )
                  }}
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
        size: 50,
        enableSorting: false,
        enableHiding: false,
        enableResizing: false,
      },
    ],
    []
  )

  const pageCount = Math.max(
    1,
    Math.ceil(filteredData.length / pagination.pageSize)
  )

  const table = useTable({
    features: dataGridFeatures,
    columns,
    data: filteredData,
    pageCount,
    getRowId: (row: UserRecord) => row.id,
    enableRowSelection: true,
    state: {
      pagination,
      sorting,
      rowSelection,
      columnVisibility,
    },
    onPaginationChange: setPagination,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
  })

  const selectedRowsCount = Object.keys(rowSelection).filter(
    (k) => rowSelection[k]
  ).length

  const handleDeleteSelected = () => {
    setData((prev) => prev.filter((user) => !rowSelection[user.id]))
    setRowSelection({})
  }

  return (
    <DataTable
      table={table}
      recordCount={filteredData.length}
      emptyTitle="No matching members found"
      emptyDescription="Try adjusting your search query or filter criteria."
    >
      {/* 1. Page Header & Actions */}
      <DataTableHeader>
        <div className="flex items-center gap-2">
          <DataTableTitle>Team Members</DataTableTitle>
          <Badge variant="secondary">
            {filteredData.length}{" "}
            {filteredData.length === 1 ? "member" : "members"}
          </Badge>
          {selectedRowsCount > 0 && (
            <Badge variant="default">{selectedRowsCount} selected</Badge>
          )}
        </div>

        <DataTableActions>
          {selectedRowsCount > 0 ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleDeleteSelected}
            >
              <Trash2Icon data-icon="inline-start" />
              Delete ({selectedRowsCount})
            </Button>
          ) : (
            <>
              <Button variant="outline" size="sm">
                <DownloadIcon data-icon="inline-start" />
                Export
              </Button>
              <Button size="sm">
                <PlusIcon data-icon="inline-start" />
                Add Member
              </Button>
            </>
          )}
        </DataTableActions>
      </DataTableHeader>

      {/* 2. Reusable Toolbar: Search, Filters & Column Visibility */}
      <DataTableToolbar>
        <DataTableToolbarGroup>
          <DataTableSearch
            placeholder="Search members..."
            value={searchTerm}
            onChange={(val) => {
              setSearchTerm(val)
              setPagination((prev: PaginationState) => ({
                ...prev,
                pageIndex: 0,
              }))
            }}
          />

          <Filters
            {...filterProps}
            size="sm"
            builderPosition="start"
            showClear
          />
        </DataTableToolbarGroup>

        <DataTableToolbarGroup>
          <DataTableColumnVisibility />
        </DataTableToolbarGroup>
      </DataTableToolbar>
    </DataTable>
  )
}
