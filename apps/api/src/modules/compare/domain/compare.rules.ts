import type {
  CompareSpecRowDto,
  CompareVariantItemDto,
  ResolvedSpecDto,
  SpecDefinitionDto,
} from '@buywise/dtos/catalog';

function formatSpecComparable(spec: ResolvedSpecDto | null): string | null {
  if (!spec) {
    return null;
  }
  const preferred = spec.measured ?? spec.claimed;
  const num = preferred?.valueNumber ?? spec.valueNumber;
  if (num !== undefined) {
    return `${String(num)}:${preferred?.unit ?? spec.unit ?? ''}`;
  }
  const bool = preferred?.valueBool ?? spec.valueBool;
  if (bool !== undefined) {
    return String(bool);
  }
  const text = preferred?.valueText ?? spec.valueText;
  if (text !== undefined) {
    return text.trim().toLowerCase();
  }
  return spec.display.trim().toLowerCase();
}

export function buildComparisonRows(input: {
  readonly items: readonly CompareVariantItemDto[];
  readonly specDefinitions: readonly SpecDefinitionDto[];
}): CompareSpecRowDto[] {
  const defByKey = new Map<string, SpecDefinitionDto>();
  for (const def of input.specDefinitions) {
    if (!defByKey.has(def.key)) {
      defByKey.set(def.key, def);
    }
  }

  const orderedKeys: string[] = [...defByKey.values()]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((d) => d.key);

  const fallbackKeys = new Set<string>();
  for (const item of input.items) {
    for (const spec of item.specs) {
      if (!defByKey.has(spec.key) && !fallbackKeys.has(spec.key)) {
        fallbackKeys.add(spec.key);
        orderedKeys.push(spec.key);
      }
    }
  }

  const rows: CompareSpecRowDto[] = [];
  for (const key of orderedKeys) {
    const def = defByKey.get(key);
    const cells = input.items.map((item) => ({
      variantId: item.variant.id,
      spec: item.specs.find((s) => s.key === key) ?? null,
    }));

    const comparableValues = cells.map((cell) =>
      formatSpecComparable(cell.spec),
    );
    const nonNullValues = comparableValues.filter(
      (v): v is string => v !== null,
    );
    if (nonNullValues.length === 0) {
      continue;
    }

    const firstSpec = cells.find((c) => c.spec !== null)?.spec ?? null;
    const unit = def?.canonicalUnit ?? firstSpec?.unit;
    const uniqueValues = new Set(nonNullValues);
    const hasDifference =
      uniqueValues.size > 1 ||
      (nonNullValues.length > 0 && nonNullValues.length < cells.length);

    rows.push({
      key,
      label: def?.label ?? key,
      group: def?.group ?? 'Specifications',
      ...(unit ? { unit } : {}),
      direction: def?.direction ?? 'NEUTRAL',
      hasDifference,
      cells,
    });
  }

  return rows;
}
