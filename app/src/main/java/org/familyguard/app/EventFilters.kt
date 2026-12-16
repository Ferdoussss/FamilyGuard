package org.familyguard.app

/**
 * Content filters applied on the phone before anything is queued.
 *
 * Two rules matter here:
 *  - Sensitive apps are skipped entirely. A banking, authenticator or password-manager
 *    notification is not something a parent dashboard should ever hold.
 *  - One-time codes are replaced before the event is written to the queue, so the code
 *    never leaves the phone even in a crash dump or an exported database.
 *
 * The server repeats the code redaction on every field it stores.
 */
object EventFilters {

    private val SENSITIVE_PACKAGES = setOf(
        // Authenticators
        "com.google.android.apps.authenticator2",
        "com.authy.authy",
        "com.microsoft.authenticator",
        "com.azure.authenticator",
        "com.duosecurity.duomobile",
        "org.fedorahosted.freeotp",
        "com.authenticator.app",
        // Password managers
        "com.lastpass.lpandroid",
        "com.onepassword.android",
        "com.agilebits.onepassword",
        "com.bitwarden.android",
        "com.x8bit.bitwarden",
        "com.dashlane",
        "com.keepersecurity.passwordmanager",
        // Banking and payments
        "com.sbi.SBIFreedomPlus",
        "com.sbi.lotusintouch",
        "com.phonepe.app",
        "net.one97.paytm",
        "com.google.android.apps.nbu.paisa.user",
        "com.paypal.android.p2pmobile",
        "com.venmo",
        "com.squareup.cash",
        "com.chase.sig.android",
        "com.bankofamerica.cashpromobile",
        "com.wf.wellsfargomobile",
        "com.hdfcbank.mobilebanking",
        "com.axis.mobile",
        "com.icicibank.mobilebanking",
        "com.kotak.mobilebanking",
        "com.digilocker.android"
    )

    private val SENSITIVE_NAME = Regex(
        "(?i)(authenticator|password.?manager|keypass|netbanking|mobilebanking|\\.banking|\\.bank\\b)"
    )

    fun isSensitive(packageName: String): Boolean {
        if (packageName.isBlank()) return true
        if (packageName in SENSITIVE_PACKAGES) return true
        return SENSITIVE_NAME.containsMatchIn(packageName)
    }

    private val OTP_CONTEXT = Regex(
        "(?i)(otp|one[-\\s]?time|verification|security code|passcode|2fa|two[-\\s]?factor|" +
            "auth(?:entication)? code|login code|sign[-\\s]?in code|code)"
    )
    private val SPACED_CODE = Regex("\\b\\d{3}[-\\s]\\d{3}\\b")
    private val CODE = Regex("\\b\\d{4,8}\\b")

    fun redactOtp(value: String?): String {
        if (value.isNullOrEmpty()) return ""
        if (!OTP_CONTEXT.containsMatchIn(value)) return value
        return CODE.replace(SPACED_CODE.replace(value, "[code hidden]"), "[code hidden]")
    }

    private val LOGIN_ALERT = Regex(
        "(?i)((new|unrecogni[sz]ed|unusual|unfamiliar)\\s+(sign[-\\s]?in|login|device|location))|" +
            "(verification code)|(security alert)|" +
            "(password\\s+(?:was\\s+|has\\s+been\\s+)?(?:changed|reset|updated))|" +
            "(2fa|two[-\\s]?factor)|((sign[-\\s]?in|login)\\s+(attempt|alert|from))"
    )

    /** New sign-in and security notices. The code that may accompany them is still redacted. */
    fun looksLikeLoginAlert(text: String): Boolean =
        text.isNotBlank() && LOGIN_ALERT.containsMatchIn(text)
}
