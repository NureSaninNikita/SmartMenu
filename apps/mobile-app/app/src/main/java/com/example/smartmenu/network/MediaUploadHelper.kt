package com.example.smartmenu.network

import android.content.Context
import android.net.Uri
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody

object MediaUploadHelper {

    const val MAX_AVATAR_BYTES = 2 * 1024 * 1024
    const val MAX_DISH_PHOTO_BYTES = 5 * 1024 * 1024

    fun createImagePart(
        context: Context,
        uri: Uri,
        maxBytes: Int,
        partName: String = "file"
    ): Result<MultipartBody.Part> {
        val resolver = context.contentResolver
        val bytes = try {
            resolver.openInputStream(uri)?.use { input ->
                val buffer = java.io.ByteArrayOutputStream()
                val chunk = ByteArray(16 * 1024)
                var total = 0
                while (true) {
                    val read = input.read(chunk)
                    if (read == -1) break
                    total += read
                    if (total > maxBytes) {
                        val limitMb = maxBytes / (1024 * 1024)
                        return Result.failure(
                            IllegalArgumentException("Розмір файлу перевищує обмеження ($limitMb МБ).")
                        )
                    }
                    buffer.write(chunk, 0, read)
                }
                buffer.toByteArray()
            } ?: return Result.failure(IllegalArgumentException("Не вдалося прочитати вибраний файл."))
        } catch (e: Exception) {
            return Result.failure(IllegalArgumentException("Помилка читання файлу: ${e.localizedMessage ?: "невідома помилка"}"))
        }

        if (bytes.isEmpty()) {
            return Result.failure(IllegalArgumentException("Вибраний файл порожній."))
        }

        val detected = detectImageFormat(bytes)
            ?: return Result.failure(IllegalArgumentException("Підтримуються лише зображення форматів JPEG, PNG або WebP."))

        val body = bytes.toRequestBody(detected.second.toMediaType())
        val part = MultipartBody.Part.createFormData(partName, "upload${detected.first}", body)
        return Result.success(part)
    }

    private fun detectImageFormat(bytes: ByteArray): Pair<String, String>? {
        if (bytes.size >= 3 &&
            bytes[0] == 0xFF.toByte() &&
            bytes[1] == 0xD8.toByte() &&
            bytes[2] == 0xFF.toByte()
        ) {
            return ".jpg" to "image/jpeg"
        }
        if (bytes.size >= 8 &&
            bytes[0] == 0x89.toByte() &&
            bytes[1] == 0x50.toByte() &&
            bytes[2] == 0x4E.toByte() &&
            bytes[3] == 0x47.toByte() &&
            bytes[4] == 0x0D.toByte() &&
            bytes[5] == 0x0A.toByte() &&
            bytes[6] == 0x1A.toByte() &&
            bytes[7] == 0x0A.toByte()
        ) {
            return ".png" to "image/png"
        }
        if (bytes.size >= 12 &&
            bytes[0] == 'R'.code.toByte() &&
            bytes[1] == 'I'.code.toByte() &&
            bytes[2] == 'F'.code.toByte() &&
            bytes[3] == 'F'.code.toByte() &&
            bytes[8] == 'W'.code.toByte() &&
            bytes[9] == 'E'.code.toByte() &&
            bytes[10] == 'B'.code.toByte() &&
            bytes[11] == 'P'.code.toByte()
        ) {
            return ".webp" to "image/webp"
        }
        return null
    }
}