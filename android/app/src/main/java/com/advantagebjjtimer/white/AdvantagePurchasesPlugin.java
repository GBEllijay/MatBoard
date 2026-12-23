package com.advantagebjjtimer.white;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import androidx.annotation.NonNull;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Google Play Billing for the same two products as the iPhone app:
 *   com.advantagebjjtimer.unlock   one-time unlock (in-app product)
 *   com.advantagebjjtimer.monthly  monthly subscription
 * plus Restore Purchases and the free-preview session count.
 *
 * Answers use the same fields as the iPhone AdvantagePurchases plugin.
 * When Google Play Billing is not available (for example a debug APK sideloaded
 * onto a phone that cannot reach Play), calls answer without locking anyone out:
 * the 3-session free preview keeps working, and buying or restoring reports that
 * the store could not be reached.
 */
@CapacitorPlugin(name = "AdvantagePurchases")
public class AdvantagePurchasesPlugin extends Plugin implements PurchasesUpdatedListener {

    static final String UNLOCK_ID = "com.advantagebjjtimer.unlock";
    static final String MONTHLY_ID = "com.advantagebjjtimer.monthly";
    static final String PREFERRED_OFFER_ID = "holiday-launch";
    private static final String PREFS = "advantage_purchases";
    private static final String PREVIEW_KEY = "preview_count";
    private static final String STORE_UNREACHABLE = "Google Play could not be reached.";

    private BillingClient client;
    private final List<Runnable> waitingForConnection = new ArrayList<>();
    private boolean connecting = false;
    private PluginCall pendingPurchase = null;
    private String pendingProductId = null;
    private final Map<String, ProductDetails> details = new HashMap<>();

    @Override
    public void load() {
        client = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            // Billing Library 8: reconnect to Google Play automatically after a dropped service connection.
            .enableAutoServiceReconnection()
            .build();
    }

    private interface Ready {
        void run(boolean connected);
    }

    private synchronized void withConnection(final Ready ready) {
        if (client == null) {
            ready.run(false);
            return;
        }
        if (client.isReady()) {
            ready.run(true);
            return;
        }
        waitingForConnection.add(() -> ready.run(client.isReady()));
        if (connecting) return;
        connecting = true;
        try {
            client.startConnection(new BillingClientStateListener() {
                @Override
                public void onBillingSetupFinished(@NonNull BillingResult result) {
                    finishConnect();
                }

                @Override
                public void onBillingServiceDisconnected() {
                    // The next call reconnects.
                }
            });
        } catch (Exception e) {
            finishConnect();
        }
    }

    private void finishConnect() {
        List<Runnable> queue;
        synchronized (this) {
            connecting = false;
            queue = new ArrayList<>(waitingForConnection);
            waitingForConnection.clear();
        }
        for (Runnable r : queue) r.run();
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private interface Purchases {
        void run(boolean ok, List<Purchase> purchases);
    }

    private void queryOwned(String type, Purchases done) {
        try {
            client.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(type).build(),
                (result, list) -> done.run(result.getResponseCode() == BillingClient.BillingResponseCode.OK, list)
            );
        } catch (Exception e) {
            done.run(false, Collections.emptyList());
        }
    }

    private static boolean owns(Purchase p, String productId) {
        return p.getPurchaseState() == Purchase.PurchaseState.PURCHASED && p.getProducts().contains(productId);
    }

    private void acknowledgeIfNeeded(Purchase p) {
        if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED || p.isAcknowledged()) return;
        try {
            client.acknowledgePurchase(
                AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(),
                result -> {}
            );
        } catch (Exception ignored) {
        }
    }

    private interface Entitlement {
        void run(boolean ok, boolean entitled, String productId);
    }

    /** Looks at both product types and reports the owned product (unlock wins over monthly). */
    private void readEntitlement(Entitlement done) {
        queryOwned(BillingClient.ProductType.INAPP, (okInapp, inapp) -> {
            boolean unlock = false;
            if (okInapp && inapp != null) {
                for (Purchase p : inapp) {
                    if (owns(p, UNLOCK_ID)) {
                        unlock = true;
                        acknowledgeIfNeeded(p);
                    }
                }
            }
            final boolean hasUnlock = unlock;
            queryOwned(BillingClient.ProductType.SUBS, (okSubs, subs) -> {
                boolean monthly = false;
                if (okSubs && subs != null) {
                    for (Purchase p : subs) {
                        if (owns(p, MONTHLY_ID)) {
                            monthly = true;
                            acknowledgeIfNeeded(p);
                        }
                    }
                }
                boolean ok = okInapp && okSubs;
                String productId = hasUnlock ? UNLOCK_ID : monthly ? MONTHLY_ID : "";
                done.run(ok, hasUnlock || monthly, productId);
            });
        });
    }

    private interface Prices {
        void run(String unlock, String monthly);
    }

    private void readPrices(Prices done) {
        // Google Play Billing rejects one query that mixes INAPP and SUBS products
        // ("All products should be of the same product type."), so each type is queried on its own.
        // If one query fails, the other still runs.
        queryDetails(UNLOCK_ID, BillingClient.ProductType.INAPP, () ->
            queryDetails(MONTHLY_ID, BillingClient.ProductType.SUBS, () ->
                done.run(priceOf(UNLOCK_ID), priceOf(MONTHLY_ID))
            )
        );
    }

    /** Queries one product of one type and stores its details. Always calls next, even on failure. */
    private void queryDetails(String productId, String type, Runnable next) {
        List<QueryProductDetailsParams.Product> products = new ArrayList<>();
        products.add(QueryProductDetailsParams.Product.newBuilder().setProductId(productId).setProductType(type).build());
        try {
            client.queryProductDetailsAsync(
                QueryProductDetailsParams.newBuilder().setProductList(products).build(),
                // Billing Library 8: the second argument is a QueryProductDetailsResult, not a List.
                (result, queryResult) -> {
                    try {
                        List<ProductDetails> list = queryResult != null ? queryResult.getProductDetailsList() : null;
                        if (list != null) {
                            for (ProductDetails d : list) details.put(d.getProductId(), d);
                        }
                    } catch (Exception ignored) {
                    }
                    next.run();
                }
            );
        } catch (Exception e) {
            next.run();
        }
    }

    interface OfferIdExtractor<T> {
        String offerId(T offer);
    }

    interface OfferPriceExtractor<T> {
        long priceMicros(T offer);
    }

    /**
     * Picks the best eligible Google Play offer:
     * 1. Prefer the offer whose offerId is PREFERRED_OFFER_ID ("holiday-launch").
     * 2. Otherwise prefer the lowest-priced non-null offer (so any other eligible discount applies).
     * 3. Fall back to the first non-null offer (the regular price) when prices tie or no discount exists.
     */
    static <T> T pickPreferredOffer(List<T> offers, OfferIdExtractor<T> idExtractor, OfferPriceExtractor<T> priceExtractor) {
        if (offers == null || offers.isEmpty()) return null;
        T best = null;
        long bestMicros = Long.MAX_VALUE;
        for (T o : offers) {
            if (o == null) continue;
            if (PREFERRED_OFFER_ID.equals(idExtractor.offerId(o))) {
                return o;
            }
            long micros = priceExtractor.priceMicros(o);
            if (best == null || micros < bestMicros) {
                best = o;
                bestMicros = micros;
            }
        }
        return best;
    }

    /** The best eligible one-time offer for an in-app product, falling back to the legacy single offer. */
    static ProductDetails.OneTimePurchaseOfferDetails oneTimeOffer(ProductDetails d) {
        if (d == null) return null;
        ProductDetails.OneTimePurchaseOfferDetails picked = pickPreferredOffer(
            d.getOneTimePurchaseOfferDetailsList(),
            ProductDetails.OneTimePurchaseOfferDetails::getOfferId,
            ProductDetails.OneTimePurchaseOfferDetails::getPriceAmountMicros
        );
        return picked != null ? picked : d.getOneTimePurchaseOfferDetails();
    }

    private static long firstPhasePriceMicros(ProductDetails.SubscriptionOfferDetails offer) {
        if (offer == null || offer.getPricingPhases() == null) return Long.MAX_VALUE;
        List<ProductDetails.PricingPhase> phases = offer.getPricingPhases().getPricingPhaseList();
        if (phases == null || phases.isEmpty() || phases.get(0) == null) return Long.MAX_VALUE;
        return phases.get(0).getPriceAmountMicros();
    }

    /** The best eligible subscription offer (preferring "holiday-launch", else lowest intro phase / regular base plan). */
    static ProductDetails.SubscriptionOfferDetails subscriptionOffer(ProductDetails d) {
        if (d == null) return null;
        return pickPreferredOffer(
            d.getSubscriptionOfferDetails(),
            ProductDetails.SubscriptionOfferDetails::getOfferId,
            AdvantagePurchasesPlugin::firstPhasePriceMicros
        );
    }

    private String priceOf(String productId) {
        ProductDetails d = details.get(productId);
        if (d == null) return "";
        ProductDetails.OneTimePurchaseOfferDetails oneTime = oneTimeOffer(d);
        if (oneTime != null && oneTime.getFormattedPrice() != null) {
            return oneTime.getFormattedPrice();
        }
        ProductDetails.SubscriptionOfferDetails sub = subscriptionOffer(d);
        if (sub != null && sub.getPricingPhases() != null) {
            List<ProductDetails.PricingPhase> phases = sub.getPricingPhases().getPricingPhaseList();
            if (phases != null && !phases.isEmpty() && phases.get(0) != null && phases.get(0).getFormattedPrice() != null) {
                // Show the discounted introductory phase price when eligible, else the regular recurring price.
                return phases.get(0).getFormattedPrice();
            }
        }
        return "";
    }

    private JSObject entitlementPayload(boolean ok, boolean entitled, String productId, String unlockPrice, String monthlyPrice, boolean skipped) {
        JSObject ret = new JSObject();
        ret.put("entitled", entitled);
        ret.put("productId", productId);
        ret.put("displayPrice", unlockPrice);
        ret.put("monthlyDisplayPrice", monthlyPrice);
        ret.put("skippedStoreKit", skipped);
        if (!ok) ret.put("error", STORE_UNREACHABLE);
        return ret;
    }

    @PluginMethod
    public void getEntitlement(final PluginCall call) {
        withConnection(connected -> {
            if (!connected) {
                call.resolve(entitlementPayload(false, false, "", "", "", true));
                return;
            }
            readEntitlement((ok, entitled, productId) ->
                readPrices((unlockPrice, monthlyPrice) ->
                    call.resolve(entitlementPayload(ok, entitled, productId, unlockPrice, monthlyPrice, false))
                )
            );
        });
    }

    private JSObject purchasePayload(String status, boolean entitled, String productId, String error) {
        JSObject ret = new JSObject();
        ret.put("ok", "success".equals(status));
        ret.put("entitled", entitled);
        ret.put("cancelled", "cancelled".equals(status));
        ret.put("pending", "pending".equals(status));
        ret.put("productId", productId);
        ret.put("displayPrice", priceOf(productId));
        ret.put("status", status);
        if (error != null) ret.put("error", error);
        return ret;
    }

    @PluginMethod
    public void purchaseUnlock(PluginCall call) {
        buy(call, UNLOCK_ID, BillingClient.ProductType.INAPP);
    }

    @PluginMethod
    public void purchaseMonthly(PluginCall call) {
        buy(call, MONTHLY_ID, BillingClient.ProductType.SUBS);
    }

    private void buy(final PluginCall call, final String productId, final String type) {
        withConnection(connected -> {
            if (!connected) {
                call.resolve(purchasePayload("failed", false, productId, STORE_UNREACHABLE));
                return;
            }
            synchronized (this) {
                if (pendingPurchase != null) {
                    call.resolve(purchasePayload("busy", false, productId, null));
                    return;
                }
            }
            Runnable launch = () -> {
                ProductDetails d = details.get(productId);
                Activity activity = getActivity();
                if (d == null || activity == null) {
                    call.resolve(purchasePayload("failed", false, productId, "This product is not available on Google Play yet."));
                    return;
                }
                BillingFlowParams.ProductDetailsParams.Builder item = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d);
                if (BillingClient.ProductType.SUBS.equals(type)) {
                    ProductDetails.SubscriptionOfferDetails offer = subscriptionOffer(d);
                    if (offer == null) {
                        call.resolve(purchasePayload("failed", false, productId, "This subscription is not available on Google Play yet."));
                        return;
                    }
                    item.setOfferToken(offer.getOfferToken());
                } else if (BillingClient.ProductType.INAPP.equals(type)) {
                    // Billing Library 8 one-time products with purchase options carry an offer token.
                    ProductDetails.OneTimePurchaseOfferDetails offer = oneTimeOffer(d);
                    String token = offer != null ? offer.getOfferToken() : null;
                    if (token != null && !token.isEmpty()) item.setOfferToken(token);
                }
                synchronized (this) {
                    pendingPurchase = call;
                    pendingProductId = productId;
                }
                BillingResult launchResult;
                try {
                    launchResult = client.launchBillingFlow(
                        activity,
                        BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(item.build())).build()
                    );
                } catch (Exception e) {
                    launchResult = null;
                }
                if (launchResult == null || launchResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    synchronized (this) {
                        pendingPurchase = null;
                        pendingProductId = null;
                    }
                    if (launchResult != null && launchResult.getResponseCode() == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
                        readEntitlement((ok, entitled, owned) ->
                            call.resolve(purchasePayload(entitled ? "success" : "failed", entitled, productId, entitled ? null : "Google Play says this is already owned."))
                        );
                    } else {
                        call.resolve(purchasePayload("failed", false, productId, launchResult != null ? launchResult.getDebugMessage() : STORE_UNREACHABLE));
                    }
                }
            };
            if (details.containsKey(productId)) launch.run();
            else readPrices((u, m) -> launch.run());
        });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult result, List<Purchase> purchases) {
        PluginCall call;
        String productId;
        synchronized (this) {
            call = pendingPurchase;
            productId = pendingProductId;
            pendingPurchase = null;
            pendingProductId = null;
        }
        int code = result.getResponseCode();
        if (purchases != null) {
            for (Purchase p : purchases) acknowledgeIfNeeded(p);
        }
        // A purchase finished outside this screen (for example a pending payment approved later).
        if (code == BillingClient.BillingResponseCode.OK && purchases != null && client != null && client.isReady()) {
            readEntitlement((ok, entitled, owned) -> {
                if (ok) {
                    JSObject event = entitlementPayload(true, entitled, owned, priceOf(UNLOCK_ID), priceOf(MONTHLY_ID), false);
                    notifyListeners("entitlementChanged", event);
                }
            });
        }
        if (call == null) return;
        final String pid = productId != null ? productId : "";
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            call.resolve(purchasePayload("cancelled", false, pid, null));
            return;
        }
        if (code != BillingClient.BillingResponseCode.OK || purchases == null) {
            if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
                readEntitlement((ok, entitled, owned) ->
                    call.resolve(purchasePayload(entitled ? "success" : "failed", entitled, pid, entitled ? null : result.getDebugMessage()))
                );
                return;
            }
            call.resolve(purchasePayload("failed", false, pid, result.getDebugMessage()));
            return;
        }
        boolean purchased = false;
        boolean pending = false;
        for (Purchase p : purchases) {
            if (!p.getProducts().contains(pid)) continue;
            if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) purchased = true;
            if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) pending = true;
        }
        if (purchased) call.resolve(purchasePayload("success", true, pid, null));
        else if (pending) call.resolve(purchasePayload("pending", false, pid, null));
        else call.resolve(purchasePayload("failed", false, pid, "Google Play did not complete the purchase."));
    }

    @PluginMethod
    public void restorePurchases(final PluginCall call) {
        withConnection(connected -> {
            JSObject ret = new JSObject();
            if (!connected) {
                ret.put("ok", false);
                ret.put("entitled", false);
                ret.put("skippedStoreKit", true);
                ret.put("error", STORE_UNREACHABLE);
                call.resolve(ret);
                return;
            }
            readEntitlement((ok, entitled, productId) -> {
                ret.put("ok", ok);
                ret.put("entitled", entitled);
                ret.put("productId", productId);
                ret.put("skippedStoreKit", false);
                if (!ok) ret.put("error", STORE_UNREACHABLE);
                call.resolve(ret);
            });
        });
    }

    @PluginMethod
    public void getPreviewCount(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("count", prefs().getInt(PREVIEW_KEY, 0));
        call.resolve(ret);
    }

    @PluginMethod
    public void setPreviewCount(PluginCall call) {
        Double raw = call.getDouble("count", 0d);
        int count = (int) Math.max(0, Math.floor(raw == null ? 0 : raw));
        prefs().edit().putInt(PREVIEW_KEY, count).apply();
        JSObject ret = new JSObject();
        ret.put("count", count);
        call.resolve(ret);
    }

    /** The iPhone app reads screenshot launch options here. Android has none. */
    @PluginMethod
    public void launchQuery(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("query", "");
        ret.put("screenshot", false);
        call.resolve(ret);
    }
}
