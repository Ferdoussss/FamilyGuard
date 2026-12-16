package org.familyguard.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Mirrors the vectors in backend/test/events.test.js so the phone and the Worker
 * cannot drift apart on redaction or on the sign-in heuristic.
 */
class EventFiltersTest {

    @Test
    fun redactsOneTimeCodes() {
        assertEquals("Your OTP is [code hidden]", EventFilters.redactOtp("Your OTP is 448213"))
        assertEquals("Your code is [code hidden]", EventFilters.redactOtp("Your code is 448213"))
        assertEquals(
            "verification code [code hidden]",
            EventFilters.redactOtp("verification code 448-213")
        )
        assertEquals("2FA: [code hidden]", EventFilters.redactOtp("2FA: 908172"))
        assertEquals("security code [code hidden]", EventFilters.redactOtp("security code 12345678"))
    }

    @Test
    fun keepsOrdinaryNumbers() {
        assertEquals("Call me on 9812345678", EventFilters.redactOtp("Call me on 9812345678"))
        assertEquals(
            "Rs 250 debited from A/c XX4412",
            EventFilters.redactOtp("Rs 250 debited from A/c XX4412")
        )
        assertEquals("", EventFilters.redactOtp(""))
        assertEquals("", EventFilters.redactOtp(null))
    }

    @Test
    fun detectsSignInAlerts() {
        assertTrue(EventFilters.looksLikeLoginAlert("New sign-in on Chrome"))
        assertTrue(EventFilters.looksLikeLoginAlert("Login from an unrecognised device"))
        assertTrue(EventFilters.looksLikeLoginAlert("Your password was changed"))
        assertFalse(EventFilters.looksLikeLoginAlert("Ayesha: are you coming home?"))
        assertFalse(EventFilters.looksLikeLoginAlert(""))
    }

    @Test
    fun skipsSensitiveApps() {
        assertTrue(EventFilters.isSensitive("com.google.android.apps.authenticator2"))
        assertTrue(EventFilters.isSensitive("com.lastpass.lpandroid"))
        assertTrue(EventFilters.isSensitive("com.hdfcbank.mobilebanking"))
        assertTrue(EventFilters.isSensitive("com.some.other.authenticator"))
        assertFalse(EventFilters.isSensitive("com.whatsapp"))
        assertFalse(EventFilters.isSensitive("com.google.android.gm"))
    }

    @Test
    fun treatsUnknownPackageAsSensitive() {
        assertTrue(EventFilters.isSensitive(""))
    }
}
