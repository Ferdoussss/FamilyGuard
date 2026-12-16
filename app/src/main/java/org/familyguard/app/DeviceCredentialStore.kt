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
 * Stores the device bearer token encrypted with a non-exportable Android Keystore key.
 * Existing plaintext tokens are migrated on first read and removed from preferences.
 */
object DeviceCredentialStore {
    private const val PREFS = "familyguard_v15"
    private const val KEY_ALIAS = "familyguard_device_token_v1"
    private const val CIPHER = "AES/GCM/NoPadding"
    private const val CIPHERTEXT = "device_token_ciphertext"
    private const val IV = "device_token_iv"

    @Synchronized
    fun getToken(context: Context): String? {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val encrypted = prefs.getString(CIPHERTEXT, null)
        val ivText = prefs.getString(IV, null)
        if (encrypted != null || ivText != null) {
            if (encrypted.isNullOrBlank() || ivText.isNullOrBlank()) {
                throw IllegalStateException("Saved FamilyGuard credentials are incomplete. Re-pair this phone after resolving the device storage issue.")
            }
            return try {
                val cipher = Cipher.getInstance(CIPHER)
                cipher.init(
                    Cipher.DECRYPT_MODE,
                    getOrCreateKey(),
                    GCMParameterSpec(128, Base64.decode(ivText, Base64.NO_WRAP))
                )
                String(cipher.doFinal(Base64.decode(encrypted, Base64.NO_WRAP)), Charsets.UTF_8)
            } catch (e: Exception) {
                throw IllegalStateException("FamilyGuard could not unlock its saved device credential. The credential was kept unchanged.", e)
            }
        }

        // One-time migration from the previous plaintext preference key.
        val legacy = prefs.getString("device_token", null) ?: return null
        saveToken(context, legacy)
        prefs.edit().remove("device_token").commit()
        return legacy
    }

    @Synchronized
    fun saveToken(context: Context, token: String) {
        require(token.length in 32..160) { "Invalid device credential length." }
        val cipher = Cipher.getInstance(CIPHER)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val encrypted = Base64.encodeToString(cipher.doFinal(token.toByteArray(Charsets.UTF_8)), Base64.NO_WRAP)
        val iv = Base64.encodeToString(cipher.iv, Base64.NO_WRAP)
        val saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(CIPHERTEXT, encrypted)
            .putString(IV, iv)
            .remove("device_token")
            .commit()
        check(saved) { "Could not save the encrypted FamilyGuard credential." }
    }

    @Synchronized
    fun clearToken(context: Context) {
        val saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .remove(CIPHERTEXT)
            .remove(IV)
            .remove("device_token")
            .commit()
        check(saved) { "Could not clear the saved FamilyGuard credential." }
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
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
