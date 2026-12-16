package org.familyguard.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Personal-device management research project.
 *
 * Stores the first-run setup decision as AES-GCM ciphertext protected by
 * an Android Keystore key. The decision is write-once for this installation.
 * This class does not control launcher visibility: FamilyGuard always keeps
 * its normal, visible launcher entry.
 */
object SetupConsentStore {
    private const val PREFS = "familyguard_setup_v1"
    private const val KEY_ALIAS = "familyguard_setup_consent_v1"
    private const val CIPHER = "AES/GCM/NoPadding"
    private const val CIPHERTEXT = "decision_ciphertext"
    private const val IV = "decision_iv"

    /**
     * Returns true for accepted, false for declined, or null before a choice.
     * Throws if saved data is incomplete or cannot be authenticated.
     */
    @Synchronized
    fun readDecision(context: Context): Boolean? {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val encrypted = prefs.getString(CIPHERTEXT, null)
        val ivText = prefs.getString(IV, null)

        if (encrypted == null && ivText == null) return null
        if (encrypted.isNullOrBlank() || ivText.isNullOrBlank()) {
            throw IllegalStateException("Saved FamilyGuard setup choice is incomplete.")
        }

        return try {
            val cipher = Cipher.getInstance(CIPHER)
            cipher.init(
                Cipher.DECRYPT_MODE,
                getOrCreateKey(),
                GCMParameterSpec(128, Base64.decode(ivText, Base64.NO_WRAP))
            )
            when (String(cipher.doFinal(Base64.decode(encrypted, Base64.NO_WRAP)), Charsets.UTF_8)) {
                "accepted" -> true
                "declined" -> false
                else -> throw IllegalStateException("Saved FamilyGuard setup choice is invalid.")
            }
        } catch (e: Exception) {
            throw IllegalStateException(
                "FamilyGuard could not verify its saved setup choice. The saved data was left unchanged.",
                e
            )
        }
    }

    /** Saves the first-run choice once. Existing decisions cannot be overwritten. */
    @Synchronized
    fun saveDecisionOnce(context: Context, accepted: Boolean) {
        check(readDecision(context) == null) {
            "A FamilyGuard setup choice has already been saved for this installation."
        }

        val cipher = Cipher.getInstance(CIPHER)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val value = if (accepted) "accepted" else "declined"
        val encrypted = Base64.encodeToString(
            cipher.doFinal(value.toByteArray(Charsets.UTF_8)),
            Base64.NO_WRAP
        )
        val iv = Base64.encodeToString(cipher.iv, Base64.NO_WRAP)

        val saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(CIPHERTEXT, encrypted)
            .putString(IV, iv)
            .commit()
        check(saved) { "Could not securely save the FamilyGuard setup choice." }
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            "AndroidKeyStore"
        )
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return generator.generateKey()
    }
}
