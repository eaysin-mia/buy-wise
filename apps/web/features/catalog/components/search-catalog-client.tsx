"use client"

import { useMemo, useState } from "react"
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
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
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
import {
  ArrowRightIcon,
  FilterIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react"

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

  const brandById = useMemo(
    () => new Map(results.brands.map((b) => [b.id, b])),
    [results.brands]
  )
  const categoryById = useMemo(
    () => new Map(results.categories.map((c) => [c.id, c])),
    [results.categories]
  )

  const categoryItems = useMemo(() => {
    const map: Record<string, string> = {}
    for (const c of allCategories) {
      map[c.slug] = c.name
    }
    return map
  }, [allCategories])

  const brandItems = useMemo(() => {
    const map: Record<string, string> = {}
    for (const b of allBrands) {
      map[b.slug] = b.name
    }
    return map
  }, [allBrands])

  const hasActiveFilters = Boolean(q.trim() || category || brand)

  const clearAllFilters = () => {
    setQ("")
    setCategory("")
    setBrand("")
    router.push(APP_ROUTES.SEARCH)
  }

  const categorySelect = (
    <Select
      items={categoryItems}
      value={category || null}
      onValueChange={(next) => {
        const val = next ?? ""
        setCategory(val)
        applyFilters({ category: val })
      }}
    >
      <SelectTrigger className="w-full md:w-44">
        <SelectValue placeholder="All categories" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem value="">All categories</SelectItem>
          {allCategories.map((cat) => (
            <SelectItem key={cat.id} value={cat.slug}>
              {cat.name}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )

  const brandSelect = (
    <Select
      items={brandItems}
      value={brand || null}
      onValueChange={(next) => {
        const val = next ?? ""
        setBrand(val)
        applyFilters({ brand: val })
      }}
    >
      <SelectTrigger className="w-full md:w-40">
        <SelectValue placeholder="All brands" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem value="">All brands</SelectItem>
          {allBrands.map((b) => (
            <SelectItem key={b.id} value={b.slug}>
              {b.name}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form
          className="flex flex-1 items-center gap-2 sm:max-w-md"
          onSubmit={(e) => {
            e.preventDefault()
            applyFilters({ q })
          }}
        >
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={MESSAGES.search.placeholder}
              aria-label={MESSAGES.search.placeholder}
            />
            {q ? (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Clear search"
                  onClick={() => {
                    setQ("")
                    applyFilters({ q: "" })
                  }}
                >
                  <XIcon />
                </InputGroupButton>
              </InputGroupAddon>
            ) : null}
          </InputGroup>

          <Sheet>
            <SheetTrigger
              render={
                <Button type="button" variant="outline" className="md:hidden">
                  <FilterIcon data-icon="inline-start" aria-hidden="true" />
                  <span>{MESSAGES.search.filtersTitle}</span>
                </Button>
              }
            />
            <SheetContent side="bottom">
              <SheetHeader>
                <SheetTitle>{MESSAGES.search.filtersTitle}</SheetTitle>
              </SheetHeader>
              <div className="p-4">
                <FieldGroup>
                  <Field>
                    <FieldLabel>Category</FieldLabel>
                    {categorySelect}
                  </Field>
                  <Field>
                    <FieldLabel>Brand</FieldLabel>
                    {brandSelect}
                  </Field>
                </FieldGroup>
              </div>
            </SheetContent>
          </Sheet>
        </form>

        <div className="hidden items-center gap-2 md:flex">
          {categorySelect}
          {brandSelect}
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearAllFilters}
            >
              Clear
            </Button>
          ) : null}
        </div>
      </div>

      {results.items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-12">
          <Empty className="max-w-md border-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>
                {category
                  ? MESSAGES.search.unsupportedCategoryTitle
                  : MESSAGES.search.noResultsTitle}
              </EmptyTitle>
              <EmptyDescription>
                {category
                  ? MESSAGES.search.unsupportedCategoryDescription
                  : MESSAGES.search.noResultsDescription}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row justify-center gap-2">
              {hasActiveFilters ? (
                <Button variant="outline" size="sm" onClick={clearAllFilters}>
                  Reset filters
                </Button>
              ) : null}
              <Button
                size="sm"
                render={<Link href={APP_ROUTES.RESEARCH} />}
                nativeButton={false}
              >
                <SparklesIcon data-icon="inline-start" aria-hidden="true" />
                <span>Start AI Research</span>
              </Button>
            </EmptyContent>
          </Empty>
        </div>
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
                <Card className="flex h-full flex-col justify-between transition-colors group-hover:border-primary/50">
                  <CardHeader>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {b ? <Badge variant="secondary">{b.name}</Badge> : null}
                      {c ? <Badge variant="outline">{c.name}</Badge> : null}
                    </div>
                    <CardTitle className="text-base">{product.name}</CardTitle>
                    <CardDescription className="line-clamp-2">
                      {product.description ??
                        "View verified prices, specs, and evidence."}
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="pt-0 text-xs font-medium text-muted-foreground group-hover:text-foreground">
                    <span>View product</span>
                    <ArrowRightIcon
                      data-icon="inline-end"
                      className="transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </CardFooter>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
