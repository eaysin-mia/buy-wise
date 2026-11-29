"use client"

import { useMemo, useState } from "react"
import {
  createFilterQuery,
  isFilterRule,
} from "@workspace/ui/components/filters/filters-query"
import type {
  FilterField,
  FilterQuery,
} from "@workspace/ui/components/filters/filters-types"

export interface UseDataGridFilterOptions<T> {
  data: T[]
  fields: FilterField[]
  initialQuery?: FilterQuery
  onFilterChange?: (query: FilterQuery) => void
}

export interface UseDataGridFilterResult<T> {
  query: FilterQuery
  setQuery: React.Dispatch<React.SetStateAction<FilterQuery>>
  filteredData: T[]
  filterProps: {
    fields: FilterField[]
    query: FilterQuery
    onQueryChange: (newQuery: FilterQuery) => void
  }
}

/**
 * Recommended architectural hook to connect ReUI Filters with TanStack Table / DataGrid.
 * Evaluates filter rules in-memory and provides standardized filterProps for <Filters />.
 */
export function useDataGridFilter<T extends Record<string, any>>({
  data,
  fields,
  initialQuery,
  onFilterChange,
}: UseDataGridFilterOptions<T>): UseDataGridFilterResult<T> {
  const [query, setQuery] = useState<FilterQuery>(
    () => initialQuery ?? createFilterQuery()
  )

  const filteredData = useMemo(() => {
    if (!query.rules.length) return data

    return data.filter((item) => {
      const results = query.rules.map((rule) => {
        if (!isFilterRule(rule)) return true

        const field = rule.path[0]
        if (!field) return true

        const rawValue = item[field]

        // Handle empty checks where value is not expected
        if (rule.operator === "is_empty") {
          return rawValue === null || rawValue === undefined || rawValue === ""
        }
        if (rule.operator === "is_not_empty") {
          return rawValue !== null && rawValue !== undefined && rawValue !== ""
        }

        // If rule requires a value but none is entered yet, skip filtering on this rule
        if (rule.value === undefined || rule.value === "") {
          return true
        }

        const itemVal = String(rawValue ?? "").toLowerCase()
        const targetVal = String(rule.value).toLowerCase()

        switch (rule.operator) {
          case "contains":
            return itemVal.includes(targetVal)
          case "does_not_contain":
            return !itemVal.includes(targetVal)
          case "starts_with":
            return itemVal.startsWith(targetVal)
          case "ends_with":
            return itemVal.endsWith(targetVal)
          case "equals":
          case "is":
            return itemVal === targetVal
          case "not_equals":
          case "is_not":
            return itemVal !== targetVal
          case "is_any_of": {
            if (Array.isArray(rule.value)) {
              return rule.value.some((v) => String(v).toLowerCase() === itemVal)
            }
            return itemVal === targetVal
          }
          case "is_none_of": {
            if (Array.isArray(rule.value)) {
              return !rule.value.some(
                (v) => String(v).toLowerCase() === itemVal
              )
            }
            return itemVal !== targetVal
          }
          default:
            return true
        }
      })

      return query.combinator === "or"
        ? results.some(Boolean)
        : results.every(Boolean)
    })
  }, [data, query])

  return {
    query,
    setQuery,
    filteredData,
    filterProps: {
      fields,
      query,
      onQueryChange: (newQuery: FilterQuery) => {
        setQuery(newQuery)
        onFilterChange?.(newQuery)
      },
    },
  }
}
