package tv.rodnoe.client

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONException
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// MainActivity serializes access on a process-wide worker.
internal class SavedAccessStore(context: Context) {
    private companion object {
        const val KEYSTORE = "AndroidKeyStore"
        const val KEY_ALIAS = "rodnoe_saved_access"
        const val SEALED = "sealed"
        const val CIPHER = "AES/GCM/NoPadding"
    }

    private val preferences = context.getSharedPreferences("rodnoe_saved_access", Context.MODE_PRIVATE)
    private val keys = KeyStore.getInstance(KEYSTORE).apply { load(null) }

    fun read(): JSONObject? {
        val sealed = preferences.getString(SEALED, null) ?: return null
        val key = keys.getKey(KEY_ALIAS, null) as? SecretKey ?: return discard()
        val parts = sealed.split('.', limit = 2)
        if (parts.size != 2) return discard()
        return try {
            val iv = Base64.decode(parts[0], Base64.NO_WRAP)
            if (iv.size != 12) return discard()
            val cipher = Cipher.getInstance(CIPHER)
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
            val bytes = cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP))
            try {
                JSONObject(bytes.toString(Charsets.UTF_8))
            } finally {
                bytes.fill(0)
            }
        } catch (_: AEADBadTagException) {
            discard()
        } catch (_: KeyPermanentlyInvalidatedException) {
            discard()
        } catch (_: IllegalArgumentException) {
            discard()
        } catch (_: JSONException) {
            discard()
        }
    }

    fun rememberAccount(username: String, password: String): JSONObject {
        val previous = read()
        val pin = previous?.takeIf { it.optString("username") == username }?.opt("pin") as? String
        write(JSONObject().put("username", username).put("password", password).put("pin", pin))
        return JSONObject().put("pin", pin)
    }

    fun rememberPin(username: String, pin: String?) {
        val record = read()?.takeIf { it.optString("username") == username } ?: return
        if (record.opt("pin") != pin) write(record.put("pin", pin))
    }

    fun clear() {
        check(preferences.edit().remove(SEALED).commit())
        keys.deleteEntry(KEY_ALIAS)
    }

    private fun discard(): Nothing? {
        clear()
        return null
    }

    private fun write(record: JSONObject) {
        val key = keys.getKey(KEY_ALIAS, null) as? SecretKey ?: KeyGenerator
            .getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
            .apply {
                init(
                    KeyGenParameterSpec.Builder(
                        KEY_ALIAS,
                        KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
                    )
                        .setKeySize(256)
                        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                        .build()
                )
            }
            .generateKey()
        val cipher = Cipher.getInstance(CIPHER)
        cipher.init(Cipher.ENCRYPT_MODE, key)
        val plain = record.toString().toByteArray(Charsets.UTF_8)
        val encrypted = try {
            cipher.doFinal(plain)
        } finally {
            plain.fill(0)
        }
        val iv = Base64.encodeToString(cipher.iv, Base64.NO_WRAP)
        val ciphertext = Base64.encodeToString(encrypted, Base64.NO_WRAP)
        check(preferences.edit().putString(SEALED, "$iv.$ciphertext").commit())
    }
}
