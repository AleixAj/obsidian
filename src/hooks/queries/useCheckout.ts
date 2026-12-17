/**
 * "Place order". There is no real payment: the API turns the cart into
 * an order, empties the cart and takes the bought products out of the
 * wishlist. Then we reload all of those, because they changed.
 */

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { checkout } from "../../lib/api";
import { accountKeys } from "./useAccount";
import { cartKeys } from "./useCartSync";
import { wishlistKeys } from "./useWishlistSync";

export function useCheckout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: checkout,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: cartKeys.cart });
      queryClient.invalidateQueries({ queryKey: accountKeys.account });
      queryClient.invalidateQueries({ queryKey: accountKeys.orders });
      queryClient.invalidateQueries({ queryKey: wishlistKeys.wishlist });
    },
  });
}
