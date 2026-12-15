// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.

import { hashKey, useMutation, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import {
  authedDelete,
  authedPatch,
  authedPost,
  authedPostText,
  authedPostTextWithHeaders,
  authedPut,
  fetchWithReauth,
  HttpError,
} from "@api/http";
import { swagStoreServiceUrls } from "@config/apiConfig";
import { useSwagStoreBasis } from "../../api/swagStoreBasis";
import type {
  SwagStoreAdminOffice,
  SwagStoreAdminProduct,
  SwagStoreOfficePatch,
  SwagStoreOptionsInput,
  SwagStoreOrderPatch,
  SwagStorePhotoUpload,
  SwagStorePhotoView,
  SwagStoreProductInput,
  SwagStoreStockMovement,
  SwagStoreStockResult,
  SwagStoreVariantPatch,
} from "../../api/swagStoreTypes";
import { orderSearchBody, type AdminOrdersView } from "../../util/adminOrdersViewState";
import { saveCsv } from "../../util/saveCsv";
import { ALERTS_KEY } from "../../shop/api/useAlerts";
import { CART_KEY, CART_SUMMARY_KEY } from "../../shop/api/useCartData";
import { PRODUCT_KEY, PRODUCTS_KEY } from "../../shop/api/useShopData";
import { ADMIN_KEY } from "./useAdminData";

/** An admin change can move any admin count or list, so all of them are read again. */
function useRefreshAdmin(): () => Promise<void> {
  const { key } = useSwagStoreBasis();
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: key(ADMIN_KEY) });
  };
}

/**
 * Move an order to its next step (PATCH /admin/orders/{orderNo}). Settled either
 * way, because a 409 means someone else moved it and the screen must catch up.
 */
export function useTransitionOrder(orderNo: string): UseMutationResult<void, Error, SwagStoreOrderPatch> {
  const { getToken } = useSwagStoreBasis();
  const refresh = useRefreshAdmin();
  return useMutation<void, Error, SwagStoreOrderPatch>({
    mutationFn: async (patch) => {
      await authedPatch(swagStoreServiceUrls.admin.order(orderNo), await getToken(), patch);
    },
    onSettled: refresh,
  });
}

/** Add a fulfilment note (POST /admin/orders/{orderNo}/notes). */
export function useAddOrderNote(orderNo: string): UseMutationResult<void, Error, string> {
  const { getToken, key } = useSwagStoreBasis();
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: async (note) => {
      await authedPost(swagStoreServiceUrls.admin.orderNotes(orderNo), await getToken(), { note });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: key(ADMIN_KEY, "order", orderNo) });
    },
  });
}

/** Save the board's current search as a CSV file: the same POST, asked for as `text/csv`. */
export function useExportOrders(): UseMutationResult<void, Error, AdminOrdersView> {
  const { getToken } = useSwagStoreBasis();
  return useMutation<void, Error, AdminOrdersView>({
    mutationFn: async (view) => {
      // Paging is still checked (limit 1 to 100), but a CSV answer ignores it: the
      // backend exports every match from the first, up to 5,000 rows.
      const body = { ...orderSearchBody(view), pagination: { limit: 100, offset: 0 } };
      const csv = await authedPostText(swagStoreServiceUrls.admin.ordersSearch, await getToken(), body, {
        Accept: "text/csv",
      });
      saveCsv("swag-store-orders.csv", csv);
    },
  });
}

/** The CSV reports Fulfilment Ops can download. */
export type SwagStoreReport = "product-sales" | "user-purchases" | "top-spenders";

export interface SwagStoreReportRequest {
  readonly report: SwagStoreReport;
  readonly body: Readonly<Record<string, unknown>>;
  readonly fileName: string;
  /** Save no file when the report holds only its header row; the result says so. */
  readonly skipEmpty?: boolean;
}

/** What a report download did. */
export interface SwagStoreReportResult {
  /** False when the report held only its header row and `skipEmpty` was asked for. */
  readonly saved: boolean;
  /**
   * True when the backend says it left rows out (the user-purchases report keeps its newest 5,000 lines). False
   * also when the header can't be read: the gateway must expose it through CORS too.
   */
  readonly truncated: boolean;
}

/** The backend's mark on a report it cut short. */
const REPORT_TRUNCATED_HEADER = "X-Report-Truncated";

/** True when the CSV has a row after its header row. */
const hasRows = (csv: string) => {
  const firstBreak = csv.indexOf("\n");
  return firstBreak !== -1 && csv.slice(firstBreak + 1).trim() !== "";
};

/** Download a report: a POST asked for as `text/csv`, saved as a file. */
export function useDownloadReport(): UseMutationResult<SwagStoreReportResult, Error, SwagStoreReportRequest> {
  const { getToken } = useSwagStoreBasis();
  return useMutation<SwagStoreReportResult, Error, SwagStoreReportRequest>({
    mutationFn: async ({ report, body, fileName, skipEmpty }) => {
      const { text, headers } = await authedPostTextWithHeaders(
        swagStoreServiceUrls.admin.report(report),
        await getToken(),
        body,
        { Accept: "text/csv" },
      );
      const truncated = headers.get(REPORT_TRUNCATED_HEADER) === "true";
      if (skipEmpty && !hasRows(text)) return { saved: false, truncated };
      saveCsv(fileName, text);
      return { saved: true, truncated };
    },
  });
}

/**
 * Office changes move the admin list, HR's list (which marks the picked ones) and shoppers' list. Only the store's
 * own lists are waited for: HR's is read from HR, which can be slow or down, and nothing should wait on that.
 */
function useRefreshOffices(): () => Promise<void> {
  const { key } = useSwagStoreBasis();
  const queryClient = useQueryClient();
  return async () => {
    void queryClient.invalidateQueries({ queryKey: key(ADMIN_KEY, "hr-offices") });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: key(ADMIN_KEY, "offices") }),
      queryClient.invalidateQueries({ queryKey: key("offices") }),
    ]);
  };
}

/**
 * Make an HR office a pickup office (POST { hrOfficeId }). The first pick adds it, collected at Reception; picking
 * one again opens it if it was closed and refreshes its name, address and country from HR. A failed pick reads HR's
 * list again, since it may be what changed.
 */
export function usePickHROffice(): UseMutationResult<void, Error, number> {
  const { getToken, key } = useSwagStoreBasis();
  const queryClient = useQueryClient();
  const refresh = useRefreshOffices();
  return useMutation<void, Error, number>({
    mutationFn: async (hrOfficeId) => {
      await authedPost<SwagStoreAdminOffice>(swagStoreServiceUrls.admin.pickupOffices, await getToken(), { hrOfficeId });
    },
    onSuccess: refresh,
    onError: () => void queryClient.invalidateQueries({ queryKey: key(ADMIN_KEY, "hr-offices") }),
  });
}

/** Change an office's collection point, hours, lead time or sort order, or open or close it. */
export function usePatchOffice(): UseMutationResult<void, Error, { id: string; patch: SwagStoreOfficePatch }> {
  const { getToken } = useSwagStoreBasis();
  const refresh = useRefreshOffices();
  return useMutation<void, Error, { id: string; patch: SwagStoreOfficePatch }>({
    mutationFn: async ({ id, patch }) => {
      await authedPatch<SwagStoreAdminOffice>(swagStoreServiceUrls.admin.pickupOffice(id), await getToken(), patch);
    },
    onSuccess: refresh,
  });
}

/** Shop reads a product change can move: stock, status and prices, and (on removal) alerts and cart lines. */
const SHOP_KEYS_A_PRODUCT_MOVES = [PRODUCTS_KEY, PRODUCT_KEY, "categories", ALERTS_KEY, CART_KEY, CART_SUMMARY_KEY] as const;

/**
 * After a product change, every admin and shop list is read again. The shop
 * keys matter to someone who holds a store role and shops in the same session.
 *
 * @param product - The saved product. Every product endpoint answers with it, so
 *   the editor shows it at once and its own query is not read again.
 * @param deletedId - A product that no longer exists. Reading it again would 404
 *   and swap the editor out before the navigation that follows the delete.
 */
function useProductSaved(): (product: SwagStoreAdminProduct | null, deletedId?: string) => Promise<void> {
  const { key } = useSwagStoreBasis();
  const queryClient = useQueryClient();
  return async (product, deletedId) => {
    if (product) queryClient.setQueryData(key(ADMIN_KEY, "product", product.id), product);
    const settledId = product?.id ?? deletedId;
    const settled = settledId ? hashKey(key(ADMIN_KEY, "product", settledId)) : undefined;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: key(ADMIN_KEY), predicate: (q) => q.queryHash !== settled }),
      ...SHOP_KEYS_A_PRODUCT_MOVES.map((part) => queryClient.invalidateQueries({ queryKey: key(part) })),
    ]);
  };
}

async function required<T>(url: string, pending: Promise<T | null>): Promise<T> {
  const value = await pending;
  if (!value) throw new HttpError(url, 204, "");
  return value;
}

/** Create a draft product (POST /admin/products). Answers with the new product, id included. */
export function useCreateProduct(): UseMutationResult<SwagStoreAdminProduct, Error, SwagStoreProductInput> {
  const { getToken } = useSwagStoreBasis();
  const saved = useProductSaved();
  return useMutation<SwagStoreAdminProduct, Error, SwagStoreProductInput>({
    mutationFn: async (input) => {
      const url = swagStoreServiceUrls.admin.products;
      return required(url, authedPost<SwagStoreAdminProduct>(url, await getToken(), input));
    },
    onSuccess: (product) => saved(product),
  });
}

/** Save a product's basics (PATCH with ProductInput). */
export function useUpdateProduct(productId: string): UseMutationResult<SwagStoreAdminProduct, Error, SwagStoreProductInput> {
  const { getToken } = useSwagStoreBasis();
  const saved = useProductSaved();
  return useMutation<SwagStoreAdminProduct, Error, SwagStoreProductInput>({
    mutationFn: async (input) => {
      const url = swagStoreServiceUrls.admin.product(productId);
      return required(url, authedPatch<SwagStoreAdminProduct>(url, await getToken(), input));
    },
    onSuccess: (product) => saved(product),
  });
}

/** Publish or restore (ACTIVE), or remove from the store (REMOVED, with a note). Orders already placed are still served. */
export function useSetProductStatus(
  productId: string,
): UseMutationResult<SwagStoreAdminProduct, Error, { status: "ACTIVE" | "REMOVED"; removalNote?: string }> {
  const { getToken } = useSwagStoreBasis();
  const saved = useProductSaved();
  return useMutation<SwagStoreAdminProduct, Error, { status: "ACTIVE" | "REMOVED"; removalNote?: string }>({
    mutationFn: async (change) => {
      const url = swagStoreServiceUrls.admin.product(productId);
      return required(url, authedPatch<SwagStoreAdminProduct>(url, await getToken(), change));
    },
    onSuccess: (product) => saved(product),
  });
}

/** Delete a product that was never published (DELETE /admin/products/{id}). */
export function useDeleteDraft(productId: string): UseMutationResult<void, Error, void> {
  const { getToken } = useSwagStoreBasis();
  const saved = useProductSaved();
  return useMutation<void, Error, void>({
    mutationFn: async () => authedDelete(swagStoreServiceUrls.admin.product(productId), await getToken()),
    onSuccess: () => saved(null, productId),
  });
}

/** Replace a product's options (PUT). The backend rebuilds the variants from them. */
export function useSetOptions(productId: string): UseMutationResult<SwagStoreAdminProduct, Error, SwagStoreOptionsInput> {
  const { getToken } = useSwagStoreBasis();
  const saved = useProductSaved();
  return useMutation<SwagStoreAdminProduct, Error, SwagStoreOptionsInput>({
    mutationFn: async (input) => {
      const url = swagStoreServiceUrls.admin.productOptions(productId);
      return required(url, authedPut<SwagStoreAdminProduct>(url, await getToken(), input));
    },
    onSuccess: (product) => saved(product),
  });
}

/** Change one variant's SKU, price change, restock date or whether it is sold. */
export function usePatchVariant(
  productId: string,
): UseMutationResult<SwagStoreAdminProduct, Error, { variantId: string; patch: SwagStoreVariantPatch }> {
  const { getToken } = useSwagStoreBasis();
  const saved = useProductSaved();
  return useMutation<SwagStoreAdminProduct, Error, { variantId: string; patch: SwagStoreVariantPatch }>({
    mutationFn: async ({ variantId, patch }) => {
      const url = swagStoreServiceUrls.admin.productVariant(productId, variantId);
      return required(url, authedPatch<SwagStoreAdminProduct>(url, await getToken(), patch));
    },
    onSuccess: (product) => saved(product),
  });
}

/** Receive, adjust or write off one variant's stock. Receiving can set off "Notify me" emails. */
export function useStockMovement(): UseMutationResult<
  SwagStoreStockResult,
  Error,
  { variantId: string; movement: SwagStoreStockMovement }
> {
  const { getToken } = useSwagStoreBasis();
  const saved = useProductSaved();
  return useMutation<SwagStoreStockResult, Error, { variantId: string; movement: SwagStoreStockMovement }>({
    mutationFn: async ({ variantId, movement }) => {
      const url = swagStoreServiceUrls.admin.stockMovements(variantId);
      return required(url, authedPost<SwagStoreStockResult>(url, await getToken(), movement));
    },
    onSuccess: () => saved(null),
  });
}

/**
 * Upload one photo for a view (POST /admin/products/{id}/images). The form has
 * no Content-Type header, so the browser adds the multipart boundary. Nothing
 * is invalidated: the product changes only when the editor saves its photo list.
 */
export function useUploadProductPhoto(
  productId: string,
): UseMutationResult<SwagStorePhotoUpload, Error, { view: SwagStorePhotoView; file: File }> {
  const { getToken } = useSwagStoreBasis();
  return useMutation<SwagStorePhotoUpload, Error, { view: SwagStorePhotoView; file: File }>({
    mutationFn: async ({ view, file }) => {
      const url = swagStoreServiceUrls.admin.productImages(productId);
      const form = new FormData();
      form.append("view", view);
      form.append("file", file, file.name);
      const res = await fetchWithReauth(url, { method: "POST", body: form }, await getToken());
      if (!res.ok) throw new HttpError(url, res.status, await res.text().catch(() => ""));
      return (await res.json()) as SwagStorePhotoUpload;
    },
  });
}
