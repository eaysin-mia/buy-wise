import { useMutation, useQueryClient } from "@tanstack/react-query"

import { catalogKeys } from "@/features/catalog/hooks/queries"
import { refreshProduct } from "@/features/catalog/lib/api"

export function useRefreshProduct(productId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => refreshProduct(productId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: catalogKeys.product(productId),
      })
    },
  })
}
