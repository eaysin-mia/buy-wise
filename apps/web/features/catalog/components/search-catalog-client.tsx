"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type {
  BrandDto,
  CategoryDto,
  SearchProductsResponseDto,
} from "@buywise/dtos/catalog"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@workspace/ui/components/sheet"
import { FilterIcon, SearchIcon } from "lucide-react"

import { EmptyState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { MESSAGES } from "@/constants/messages"

export interface SearchCatalogClientProps {
  readonly initialQuery: string
  readonly initialCategory?: string
  readonly initialBrand?: string
  readonly results: SearchProductsResponseDto
  readonly allCategories: readonly CategoryDto[]
  readonly allBrands: readonly BrandDto[]
}

export function SearchCatalogClient({
  initialQuery,
  initialCategory,
  initialBrand,
  results,
  allCategories,
  allBrands,
}: SearchCatalogClientProps) {
  const router = useRouter()
  const [q, setQ] = useState(initialQuery)
  const [category, setCategory] = useState(initialCategory ?? "")
  const [brand, setBrand] = useState(initialBrand ?? "")

  const applyFilters = (next: {
    q?: string
    category?: string
    brand?: string
  }) => {
    const params = new URLSearchParams()
    const nextQ = (next.q ?? q).trim()
    const nextCat = (next.category ?? category).trim()
    const nextBrand = (next.brand ?? brand).trim()
    if (nextQ) params.set("q", nextQ)
    if (nextCat) params.set("category", nextCat)
    if (nextBrand) params.set("brand", nextBrand)
    const qs = params.toString()
    router.push(qs ? `${APP_ROUTES.SEARCH}?${qs}` : APP_ROUTES.SEARCH)
  }

  const brandById = new Map(results.brands.map((b) => [b.id, b]))
  const categoryById = new Map(results.categories.map((c) => [c.id, c]))

  const filterControls = (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="filter-category">Category</FieldLabel>
        <Select
          value={category || "__all__"}
          onValueChange={(next) => {
            const val = next === "__all__" || !next ? "" : next
            setCategory(val)
            applyFilters({ category: val })
          }}
        >
          <SelectTrigger id="filter-category" className="min-h-11 w-full">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="__all__">All categories</SelectItem>
              {allCategories.map((cat) => (
                <SelectItem key={cat.id} value={cat.slug}>
                  {cat.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel htmlFor="filter-brand">Brand</FieldLabel>
        <Select
          value={brand || "__all__"}
          onValueChange={(next) => {
            const val = next === "__all__" || !next ? "" : next
            setBrand(val)
            applyFilters({ brand: val })
          }}
        >
          <SelectTrigger id="filter-brand" className="min-h-11 w-full">
            <SelectValue placeholder="All brands" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="__all__">All brands</SelectItem>
              {allBrands.map((b) => (
                <SelectItem key={b.id} value={b.slug}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </Field>
    </FieldGroup>
  )

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          applyFilters({ q })
        }}
      >
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={MESSAGES.search.placeholder}
          className="min-h-11 flex-1"
        />
        <Button type="submit" className="min-h-11 px-4">
          <SearchIcon data-icon="inline-start" aria-hidden="true" />
          <span>Search</span>
        </Button>

        <Sheet>
          <SheetTrigger
            render={
              <Button
                type="button"
                variant="outline"
                className="min-h-11 md:hidden"
              >
                <FilterIcon data-icon="inline-start" aria-hidden="true" />
                <span>{MESSAGES.search.filtersTitle}</span>
              </Button>
            }
          />
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>{MESSAGES.search.filtersTitle}</SheetTitle>
            </SheetHeader>
            <div className="p-4">{filterControls}</div>
          </SheetContent>
        </Sheet>
      </form>

      <div className="grid gap-6 md:grid-cols-[240px_1fr]">
        <aside className="hidden md:block">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {MESSAGES.search.filtersTitle}
              </CardTitle>
            </CardHeader>
            <CardContent>{filterControls}</CardContent>
          </Card>
        </aside>

        <div>
          {results.items.length === 0 ? (
            <EmptyState
              title={
                category
                  ? MESSAGES.search.unsupportedCategoryTitle
                  : MESSAGES.search.noResultsTitle
              }
              description={
                category
                  ? MESSAGES.search.unsupportedCategoryDescription
                  : MESSAGES.search.noResultsDescription
              }
              action={
                <Button
                  render={<Link href={APP_ROUTES.RESEARCH} />}
                  nativeButton={false}
                >
                  Start AI Research
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {results.items.map((product) => {
                const b = brandById.get(product.brandId)
                const c = categoryById.get(product.categoryId)
                return (
                  <Link
                    key={product.id}
                    href={APP_ROUTES.PRODUCT(product.slug)}
                    className="group block"
                  >
                    <Card className="h-full transition-colors group-hover:border-primary/50">
                      <CardHeader>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {b ? (
                            <Badge variant="secondary">{b.name}</Badge>
                          ) : null}
                          {c ? <Badge variant="outline">{c.name}</Badge> : null}
                        </div>
                        <CardTitle className="text-base">
                          {product.name}
                        </CardTitle>
                        <CardDescription className="line-clamp-2">
                          {product.description ??
                            "View verified prices, specs, and evidence."}
                        </CardDescription>
                      </CardHeader>
                    </Card>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
