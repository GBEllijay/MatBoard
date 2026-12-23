package com.advantagebjjtimer.white;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import java.util.Arrays;
import java.util.Collections;
import org.junit.Test;

public class AdvantagePurchasesPluginTest {

    private static final class FakeOffer {
        final String offerId;
        final long priceMicros;
        final String token;

        FakeOffer(String offerId, long priceMicros, String token) {
            this.offerId = offerId;
            this.priceMicros = priceMicros;
            this.token = token;
        }
    }

    @Test
    public void prefersHolidayLaunchEvenWhenRegularIsFirst() {
        FakeOffer regular = new FakeOffer(null, 19_990_000L, "tok-regular");
        FakeOffer holiday = new FakeOffer("holiday-launch", 9_990_000L, "tok-holiday");
        FakeOffer picked = AdvantagePurchasesPlugin.pickPreferredOffer(
            Arrays.asList(regular, holiday),
            o -> o.offerId,
            o -> o.priceMicros
        );
        assertEquals("tok-holiday", picked.token);
    }

    @Test
    public void fallsBackToRegularWhenHolidayOfferNotAvailable() {
        FakeOffer regular = new FakeOffer(null, 19_990_000L, "tok-regular");
        FakeOffer picked = AdvantagePurchasesPlugin.pickPreferredOffer(
            Collections.singletonList(regular),
            o -> o.offerId,
            o -> o.priceMicros
        );
        assertEquals("tok-regular", picked.token);
    }

    @Test
    public void prefersLowestPricedOfferWhenAnotherDiscountIsActive() {
        FakeOffer regular = new FakeOffer(null, 1_990_000L, "tok-base");
        FakeOffer promo = new FakeOffer("spring-sale", 990_000L, "tok-spring");
        FakeOffer picked = AdvantagePurchasesPlugin.pickPreferredOffer(
            Arrays.asList(regular, promo),
            o -> o.offerId,
            o -> o.priceMicros
        );
        assertEquals("tok-spring", picked.token);
    }

    @Test
    public void returnsNullForEmptyOffers() {
        assertNull(AdvantagePurchasesPlugin.pickPreferredOffer(Collections.emptyList(), o -> null, o -> 0L));
    }
}
